package com.airbeats.mobile

import android.Manifest
import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.ComponentName
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.LocationManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.provider.Settings
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import org.json.JSONObject
import java.io.BufferedReader
import java.io.BufferedWriter
import java.io.File
import java.io.FileInputStream
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.security.MessageDigest
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketTimeoutException
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.charset.StandardCharsets
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

class AirBeatsNativeModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext), LifecycleEventListener {

  companion object {
    @Volatile private var activeInstance: AirBeatsNativeModule? = null

    fun handleAppTaskRemoved() {
      activeInstance?.performTaskTerminationCleanup()
    }
    private const val SYNC_EVENT = "AirBeatsSyncEvent"
    private const val DISCOVERY_MAGIC = "AIRBEATS_SYNC_V1"
    private const val PROBE_MAGIC = "AIRBEATS_DISCOVER_V1"
    private const val DEFAULT_TCP_PORT = 47831
    private const val DISCOVERY_UDP_PORT = 47832
    private const val CLOCK_UDP_PORT = 47833
    private const val CLOCK_PACKET_BYTES = 36
    private const val CLOCK_MAGIC = 0x41424353 // "ABCS"
    private const val CLOCK_TYPE_PING: Byte = 1
    private const val CLOCK_TYPE_PONG: Byte = 2
    private const val MAX_PACKET_BYTES = 32768
    private const val MAX_PEERS = 8
    private const val MAX_BACKUP_BYTES = 5 * 1024 * 1024
    private const val BACKUP_FILE_NAME = "airbeats-library-backup.json"
    private val IPV4_REGEX = Regex("^(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})$")
  }

  private val ioExecutor: ExecutorService = Executors.newCachedThreadPool()
  private val audioExecutor: ExecutorService = Executors.newSingleThreadExecutor()
  private val mainHandler = Handler(Looper.getMainLooper())
  private val sessionActive = AtomicBoolean(false)
  private val discoveryActive = AtomicBoolean(false)
  private val terminationSeq = AtomicLong(2_100_000_000L)
  @Volatile private var activeSessionToken: String = ""
  @Volatile private var shutdownSessionId: String = ""
  @Volatile private var shutdownSessionSecret: String = ""
  @Volatile private var shutdownDeviceId: String = ""
  @Volatile private var shutdownRole: String = ""

  init {
    activeInstance = this
    try {
      reactContext.addLifecycleEventListener(this)
    } catch (_: Exception) {
    }
  }
  private val progressiveDownloader by lazy {
    AirBeatsProgressiveDownloader(
      reactContext.applicationContext,
      getActiveSessionId = { activeSessionToken }
    ) { key, pct, bytesWritten, expectedBytes, thresholdReached, completed, localFileUri, chunkSource, peerChunksReceived ->
      val body = JSONObject().apply {
        put("key", key)
        put("pct", pct)
        put("bytesWritten", bytesWritten)
        put("expectedBytes", expectedBytes)
        put("thresholdReached", thresholdReached)
        put("completed", completed)
        put("localFileUri", localFileUri)
        put("chunkSource", chunkSource)
        put("peerChunksReceived", peerChunksReceived)
      }.toString()
      emitSyncEvent("download_progress", payload = body)
    }
  }
  private val chunkServer by lazy {
    AirBeatsChunkServer(
      port = 47834,
      isPeerAllowed = { ip -> sessionActive.get() && isPrivateLanIpv4(ip) && (connectedLanIps.isEmpty() || connectedLanIps.contains(ip)) },
      getSessionId = { activeSessionToken },
      readChunkSlice = { key, offset, len -> progressiveDownloader.readLocalChunkSnapshot(key, offset, len) }
    )
  }

  private var tcpServerSocket: ServerSocket? = null
  private var hostBeaconSocket: DatagramSocket? = null
  private var hostClockUdpSocket: DatagramSocket? = null
  private var clientClockUdpSocket: DatagramSocket? = null
  @Volatile private var clientClockHostIp: String = ""
  private var discoverySocket: DatagramSocket? = null
  private var multicastLock: WifiManager.MulticastLock? = null
  private var wifiPerfLock: WifiManager.WifiLock? = null
  private var discoveryTimeoutRunnable: Runnable? = null

  private val peers = ConcurrentHashMap<String, PeerChannel>()
  private val connectedLanIps = ConcurrentHashMap.newKeySet<String>()

  private data class PeerChannel(
    val address: String,
    val name: String,
    val socket: Socket,
    val writer: BufferedWriter
  )

  override fun getName(): String = "AirBeatsNative"

  @Suppress("UNUSED_PARAMETER")
  @ReactMethod
  fun addListener(eventName: String?) {
    // Required for RN NativeEventEmitter
  }

  @Suppress("UNUSED_PARAMETER")
  @ReactMethod
  fun removeListeners(count: Int) {
    // Required for RN NativeEventEmitter
  }

  private fun emitSyncEvent(type: String, address: String? = null, name: String? = null, payload: String? = null) {
    try {
      val map = Arguments.createMap().apply {
        putString("type", type)
        if (address != null) putString("address", address)
        if (name != null) putString("name", name)
        if (payload != null) putString("payload", payload)
      }
      reactContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit(SYNC_EVENT, map)
    } catch (_: Exception) {
    }
  }

  private fun hasLocationPermission(): Boolean {
    return ContextCompat.checkSelfPermission(reactContext, Manifest.permission.ACCESS_FINE_LOCATION) ==
      PackageManager.PERMISSION_GRANTED ||
      ContextCompat.checkSelfPermission(reactContext, Manifest.permission.ACCESS_COARSE_LOCATION) ==
      PackageManager.PERMISSION_GRANTED
  }

  private fun isLocationEnabled(): Boolean {
    val lm = reactContext.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return true
    return try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        lm.isLocationEnabled
      } else {
        @Suppress("DEPRECATION")
        lm.isProviderEnabled(LocationManager.GPS_PROVIDER) ||
          lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
      }
    } catch (_: Exception) {
      true
    }
  }

  private fun isPrivateLanIpv4(rawIp: String?): Boolean {
    if (rawIp.isNullOrBlank()) return false
    val match = IPV4_REGEX.matchEntire(rawIp.trim()) ?: return false
    val a = match.groupValues[1].toIntOrNull() ?: return false
    val b = match.groupValues[2].toIntOrNull() ?: return false
    val c = match.groupValues[3].toIntOrNull() ?: return false
    val d = match.groupValues[4].toIntOrNull() ?: return false
    if (a > 255 || b > 255 || c > 255 || d > 255) return false

    if (a == 10) return true
    if (a == 172 && b in 16..31) return true
    if (a == 192 && b == 168) return true
    return false
  }

  private data class LanInterfaceInfo(
    val ifaceName: String,
    val ip: String,
    val broadcastIp: String?,
    val isHotspotAp: Boolean
  )

  private fun enumerateLanInterfaces(): List<LanInterfaceInfo> {
    val list = mutableListOf<LanInterfaceInfo>()
    try {
      val ifaces = NetworkInterface.getNetworkInterfaces() ?: return list
      while (ifaces.hasMoreElements()) {
        val ni = ifaces.nextElement()
        if (!ni.isUp || ni.isLoopback || ni.isVirtual) continue
        val nName = ni.name.orEmpty().lowercase()
        val isAp = nName.startsWith("ap") ||
          nName.startsWith("swlan") ||
          nName.startsWith("softap") ||
          nName.startsWith("rndis") ||
          nName.contains("tether")

        for (ifAddr in ni.interfaceAddresses) {
          val inet = ifAddr.address
          if (inet is Inet4Address && !inet.isLoopbackAddress && isPrivateLanIpv4(inet.hostAddress)) {
            val ip = inet.hostAddress ?: continue
            val bcast = ifAddr.broadcast?.hostAddress
            list.add(LanInterfaceInfo(nName, ip, bcast, isAp))
          }
        }
      }
    } catch (_: Exception) {
    }
    return list
  }

  private fun isHotspotEnabledOnWifiManager(): Boolean {
    return try {
      val wifi = reactContext.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager ?: return false
      val method = wifi.javaClass.getDeclaredMethod("getWifiApState")
      method.isAccessible = true
      val state = method.invoke(wifi) as? Int ?: 0
      // Android hidden WIFI_AP_STATE_ENABLED is 13
      state == 13
    } catch (_: Exception) {
      false
    }
  }

  private fun getWifiGatewayIpv4(): String? {
    try {
      val cm = reactContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
      if (cm != null) {
        val network = cm.activeNetwork
        val lp = if (network != null) cm.getLinkProperties(network) else null
        if (lp != null) {
          for (route in lp.routes) {
            val gw = route.gateway
            if (route.isDefaultRoute && gw is Inet4Address && isPrivateLanIpv4(gw.hostAddress)) {
              return gw.hostAddress
            }
          }
        }
      }
    } catch (_: Exception) {
    }
    return try {
      val wifi = reactContext.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
      @Suppress("DEPRECATION")
      val gwInt = wifi?.dhcpInfo?.gateway ?: 0
      if (gwInt != 0) {
        val candidate = String.format(
          "%d.%d.%d.%d",
          gwInt and 0xff,
          (gwInt shr 8) and 0xff,
          (gwInt shr 16) and 0xff,
          (gwInt shr 24) and 0xff
        )
        if (isPrivateLanIpv4(candidate)) candidate else null
      } else {
        null
      }
    } catch (_: Exception) {
      null
    }
  }

  private fun getDeviceModelName(): String {
    val model = Build.MODEL?.trim().orEmpty()
    val brand = Build.MANUFACTURER?.trim().orEmpty()
    return when {
      model.isNotEmpty() && brand.isNotEmpty() && !model.lowercase().startsWith(brand.lowercase()) ->
        "$brand $model"
      model.isNotEmpty() -> model
      else -> "Android Phone"
    }
  }

  @SuppressLint("MissingPermission")
  @ReactMethod
  fun getNetworkSyncState(promise: Promise) {
    try {
      val wifi = reactContext.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
      val cm = reactContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
      val activeCaps = cm?.activeNetwork?.let { cm.getNetworkCapabilities(it) }
      val wifiConnected = activeCaps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
      val internetConnected = activeCaps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true &&
        (Build.VERSION.SDK_INT < Build.VERSION_CODES.M ||
          activeCaps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED))
      val isMetered = cm?.isActiveNetworkMetered == true
      val downstreamBandwidthKbps = activeCaps?.linkDownstreamBandwidthKbps ?: 0

      val interfaces = enumerateLanInterfaces()
      val apInterface = interfaces.firstOrNull { it.isHotspotAp }
      val wlanInterface = interfaces.firstOrNull { it.ifaceName.startsWith("wlan") }
      val preferred = apInterface ?: wlanInterface ?: interfaces.firstOrNull()

      val hotspotActive = apInterface != null || isHotspotEnabledOnWifiManager()
      val gatewayIp = getWifiGatewayIpv4()
      @Suppress("DEPRECATION")
      val connInfoFreq = try {
        if (wifiConnected) wifi?.connectionInfo?.frequency ?: 0 else 0
      } catch (_: Exception) {
        0
      }
      val is5Ghz = connInfoFreq >= 4900
      val supports5Ghz = try {
        wifi?.is5GHzBandSupported == true
      } catch (_: Exception) {
        false
      }

      val map = Arguments.createMap().apply {
        putBoolean("wifiEnabled", wifi?.isWifiEnabled == true)
        putBoolean("wifiConnected", wifiConnected)
        putBoolean("internetConnected", internetConnected)
        putBoolean("isMetered", isMetered)
        putInt("downstreamBandwidthKbps", downstreamBandwidthKbps)
        putBoolean("hotspotActive", hotspotActive)
        putInt("wifiFrequencyMhz", connInfoFreq)
        putBoolean("is5GhzBand", is5Ghz)
        putBoolean("supports5GhzBand", supports5Ghz)
        putString("localIp", preferred?.ip ?: "")
        putString("gatewayIp", gatewayIp ?: "")
        putBoolean("locationEnabled", isLocationEnabled())
        putBoolean("locationPermissionGranted", hasLocationPermission())
        putBoolean("isDiscovering", discoveryActive.get())
        putString("deviceName", getDeviceModelName())
      }
      promise.resolve(map)
    } catch (ex: Exception) {
      promise.reject("NET_STATE_ERROR", ex.message)
    }
  }

  @ReactMethod
  fun openHotspotSettings(promise: Promise) {
    val candidates = listOf(
      Intent().apply {
        component = ComponentName("com.android.settings", "com.android.settings.TetherSettings")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      },
      Intent(Settings.ACTION_WIRELESS_SETTINGS).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) },
      Intent(Settings.ACTION_WIFI_SETTINGS).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
    )
    for (intent in candidates) {
      try {
        reactContext.startActivity(intent)
        promise.resolve(true)
        return
      } catch (_: Exception) {
      }
    }
    promise.reject("SETTINGS_ERROR", "Unable to open Hotspot settings.")
  }

  @ReactMethod
  fun openWifiSettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_WIFI_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (ex: Exception) {
      promise.reject("WIFI_SETTINGS_ERROR", ex.message ?: "Unable to open Wi-Fi settings.")
    }
  }

  @ReactMethod
  fun openLocationSettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (ex: Exception) {
      promise.reject("LOCATION_SETTINGS_FAILED", ex.message ?: "Unable to open Location settings.")
    }
  }

  @SuppressLint("ObsoleteSdkInt")
  private fun acquireLowLatencyWifiLock() {
    releaseLowLatencyWifiLock()
    try {
      val wifi = reactContext.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager ?: return
      val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        WifiManager.WIFI_MODE_FULL_LOW_LATENCY
      } else {
        @Suppress("DEPRECATION")
        WifiManager.WIFI_MODE_FULL_HIGH_PERF
      }
      wifiPerfLock = wifi.createWifiLock(mode, "AirBeatsSyncLowLatencyLock")?.apply {
        setReferenceCounted(false)
        acquire()
      }
    } catch (_: Exception) {
    }
  }

  private fun releaseLowLatencyWifiLock() {
    try {
      if (wifiPerfLock?.isHeld == true) {
        wifiPerfLock?.release()
      }
    } catch (_: Exception) {
    }
    wifiPerfLock = null
  }

  private fun startHostUdpClockResponder() {
    try {
      hostClockUdpSocket?.close()
    } catch (_: Exception) {
    }
    ioExecutor.execute {
      var udpSock: DatagramSocket? = null
      try {
        udpSock = DatagramSocket(null).apply {
          reuseAddress = true
          soTimeout = 1000
          bind(InetSocketAddress(CLOCK_UDP_PORT))
        }
        hostClockUdpSocket = udpSock
        val buf = ByteArray(64)
        val replyBytes = ByteArray(CLOCK_PACKET_BYTES)
        val replyBb = ByteBuffer.wrap(replyBytes).order(ByteOrder.BIG_ENDIAN)

        while (sessionActive.get() && !udpSock.isClosed) {
          try {
            val dp = DatagramPacket(buf, buf.size)
            udpSock.receive(dp)
            val t1RecvNs = AirBeatsOboeBridge.getMonotonicNs()

            val srcIp = dp.address?.hostAddress ?: continue
            if (!isPrivateLanIpv4(srcIp)) continue
            if (connectedLanIps.isNotEmpty() && !connectedLanIps.contains(srcIp)) continue
            if (dp.length < CLOCK_PACKET_BYTES) continue

            val bb = ByteBuffer.wrap(dp.data, 0, dp.length).order(ByteOrder.BIG_ENDIAN)
            if (bb.int != CLOCK_MAGIC) continue
            val pktType = bb.get()
            if (pktType != CLOCK_TYPE_PING) continue
            val seq = bb.int
            bb.get(); bb.get(); bb.get()
            val t0Ns = bb.long

            replyBb.clear()
            replyBb.putInt(CLOCK_MAGIC)
            replyBb.put(CLOCK_TYPE_PONG)
            replyBb.putInt(seq)
            replyBb.put(0); replyBb.put(0); replyBb.put(0)
            replyBb.putLong(t0Ns)
            replyBb.putLong(t1RecvNs)
            val t2SendNs = AirBeatsOboeBridge.getMonotonicNs()
            replyBb.putLong(t2SendNs)

            udpSock.send(DatagramPacket(replyBytes, CLOCK_PACKET_BYTES, dp.address, dp.port))
          } catch (_: SocketTimeoutException) {
          } catch (_: Exception) {
            if (!sessionActive.get()) break
          }
        }
      } catch (_: Exception) {
      } finally {
        try {
          udpSock?.close()
        } catch (_: Exception) {
        }
      }
    }
  }

  private fun startClientUdpClockListener(hostIp: String) {
    clientClockHostIp = hostIp
    try {
      clientClockUdpSocket?.close()
    } catch (_: Exception) {
    }
    // Bind synchronously before spawning reader thread so the initial UDP burst never races socket open
    val udpSock = try {
      DatagramSocket(0).apply {
        reuseAddress = true
        soTimeout = 1000
      }
    } catch (_: Exception) {
      null
    } ?: return
    clientClockUdpSocket = udpSock

    ioExecutor.execute {
      try {
        val buf = ByteArray(64)

        while (sessionActive.get() && !udpSock.isClosed) {
          try {
            val dp = DatagramPacket(buf, buf.size)
            udpSock.receive(dp)
            val t3RecvNs = AirBeatsOboeBridge.getMonotonicNs()
            if (dp.address?.hostAddress != clientClockHostIp) continue
            if (dp.length < CLOCK_PACKET_BYTES) continue

            val bb = ByteBuffer.wrap(dp.data, 0, dp.length).order(ByteOrder.BIG_ENDIAN)
            if (bb.int != CLOCK_MAGIC) continue
            if (bb.get() != CLOCK_TYPE_PONG) continue
            val seq = bb.int
            bb.get(); bb.get(); bb.get()
            val t0Ns = bb.long
            val t1Ns = bb.long
            val t2Ns = bb.long

            val payload = JSONObject().apply {
              put("seq", seq)
              put("t0Ms", t0Ns.toDouble() / 1_000_000.0)
              put("t1Ms", t1Ns.toDouble() / 1_000_000.0)
              put("t2Ms", t2Ns.toDouble() / 1_000_000.0)
              put("t3Ms", t3RecvNs.toDouble() / 1_000_000.0)
            }.toString()

            emitSyncEvent("clock_pong_udp", address = hostIp, payload = payload)
          } catch (_: SocketTimeoutException) {
          } catch (_: Exception) {
            if (!sessionActive.get()) break
          }
        }
      } catch (_: Exception) {
      } finally {
        try {
          udpSock?.close()
        } catch (_: Exception) {
        }
      }
    }
  }

  @ReactMethod
  fun sendUdpClockPing(hostIp: String, port: Int, seq: Int, promise: Promise) {
    val cleanIp = hostIp.trim().split(":")[0]
    val targetPort = if (port in 1024..65535) port else CLOCK_UDP_PORT
    if (!sessionActive.get() || !isPrivateLanIpv4(cleanIp)) {
      promise.resolve(false)
      return
    }
    val sock = clientClockUdpSocket
    if (sock == null || sock.isClosed) {
      promise.resolve(false)
      return
    }
    ioExecutor.execute {
      try {
        val bytes = ByteArray(CLOCK_PACKET_BYTES)
        val bb = ByteBuffer.wrap(bytes).order(ByteOrder.BIG_ENDIAN)
        bb.putInt(CLOCK_MAGIC)
        bb.put(CLOCK_TYPE_PING)
        bb.putInt(seq)
        bb.put(0); bb.put(0); bb.put(0)
        bb.putLong(AirBeatsOboeBridge.getMonotonicNs())
        bb.putLong(0L)
        bb.putLong(0L)
        sock.send(DatagramPacket(bytes, CLOCK_PACKET_BYTES, InetAddress.getByName(cleanIp), targetPort))
        promise.resolve(true)
      } catch (_: Exception) {
        promise.resolve(false)
      }
    }
  }

  @ReactMethod
  fun getMonotonicMs(promise: Promise) {
    promise.resolve(AirBeatsOboeBridge.getMonotonicNs().toDouble() / 1_000_000.0)
  }

  @ReactMethod
  fun getOutputLatencyEstimate(promise: Promise) {
    val info = AirBeatsOboeBridge.estimateOutputLatency(reactContext)
    val map = Arguments.createMap().apply {
      putString("route", info.route)
      putDouble("estimatedMs", info.estimatedMs)
      putBoolean("hardwareMeasured", info.hardwareMeasured)
      putBoolean("nativeOboeAvailable", AirBeatsOboeBridge.nativeLoaded)
    }
    promise.resolve(map)
  }

  @ReactMethod
  fun prepareNativeSyncTrack(filePath: String, promise: Promise) {
    audioExecutor.execute {
      try {
        val decoded = AirBeatsOboeBridge.decodeLocalFileToPcm(filePath, reactContext.cacheDir)
        val loaded = AirBeatsOboeBridge.nativeLoadPcm(decoded.pcm, decoded.sampleRate, decoded.channels)
        if (!loaded) {
          promise.reject("OBOE_OPEN_FAILED", "Unable to open Oboe low-latency audio stream.")
          return@execute
        }
        AirBeatsOboeBridge.nativePrewarm()
        val tele = AirBeatsOboeBridge.nativeGetTelemetry()
        val res = Arguments.createMap().apply {
          putBoolean("ready", true)
          putString("engineName", AirBeatsOboeBridge.mapApiName(tele[5].toInt()))
          putDouble("outputLatencyMs", tele[3])
          putDouble("durationMs", tele[7])
          putInt("sampleRate", decoded.sampleRate)
          putInt("channels", decoded.channels)
        }
        promise.resolve(res)
      } catch (ex: Exception) {
        promise.reject("NATIVE_PREPARE_FAILED", ex.message ?: "Native decode/prepare failed.")
      }
    }
  }

  @ReactMethod
  fun prepareSyncTestImpulse(durationSec: Int, promise: Promise) {
    audioExecutor.execute {
      try {
        if (!AirBeatsOboeBridge.nativeLoaded) {
          promise.reject("OBOE_UNAVAILABLE", "Native Oboe library is not loaded.")
          return@execute
        }
        val impulse = AirBeatsOboeBridge.generateSyncTestImpulsePcm(durationSec)
        val loaded = AirBeatsOboeBridge.nativeLoadPcm(impulse.pcm, impulse.sampleRate, impulse.channels)
        if (!loaded) {
          promise.reject("OBOE_OPEN_FAILED", "Unable to open Oboe test impulse stream.")
          return@execute
        }
        AirBeatsOboeBridge.nativePrewarm()
        val tele = AirBeatsOboeBridge.nativeGetTelemetry()
        val res = Arguments.createMap().apply {
          putBoolean("ready", true)
          putString("engineName", AirBeatsOboeBridge.mapApiName(tele[5].toInt()))
          putDouble("outputLatencyMs", tele[3])
          putDouble("durationMs", tele[7])
        }
        promise.resolve(res)
      } catch (ex: Exception) {
        promise.reject("IMPULSE_FAILED", ex.message ?: "Unable to prepare sync test impulse.")
      }
    }
  }

  @ReactMethod
  fun scheduleNativeSyncStart(targetMonoMs: Double, startPosMs: Double, promise: Promise) {
    if (!AirBeatsOboeBridge.nativeLoaded) {
      promise.resolve(false)
      return
    }
    val targetNs = (targetMonoMs * 1_000_000.0).toLong()
    promise.resolve(AirBeatsOboeBridge.nativeScheduleStart(targetNs, startPosMs))
  }

  @ReactMethod
  fun pauseNativeSync(promise: Promise) {
    if (!AirBeatsOboeBridge.nativeLoaded) {
      promise.resolve(false)
      return
    }
    promise.resolve(AirBeatsOboeBridge.nativePause())
  }

  @ReactMethod
  fun stopNativeSync(promise: Promise) {
    if (!AirBeatsOboeBridge.nativeLoaded) {
      promise.resolve(false)
      return
    }
    promise.resolve(AirBeatsOboeBridge.nativeStop())
  }

  @ReactMethod
  fun seekNativeSyncMs(posMs: Double, promise: Promise) {
    if (!AirBeatsOboeBridge.nativeLoaded) {
      promise.resolve(false)
      return
    }
    promise.resolve(AirBeatsOboeBridge.nativeSeekMs(posMs))
  }

  @ReactMethod
  fun setNativeSyncRate(rate: Double, promise: Promise) {
    if (!AirBeatsOboeBridge.nativeLoaded) {
      promise.resolve(false)
      return
    }
    promise.resolve(AirBeatsOboeBridge.nativeSetRate(rate))
  }

  @ReactMethod
  fun getNativeAudioTelemetry(promise: Promise) {
    if (!AirBeatsOboeBridge.nativeLoaded) {
      promise.resolve(null)
      return
    }
    val tele = AirBeatsOboeBridge.nativeGetTelemetry()
    val stateCode = tele[0].toInt()
    val posMs = tele[1]
    val outLatMs = tele[3]
    val map = Arguments.createMap().apply {
      putInt("stateCode", stateCode)
      putBoolean("isPlaying", stateCode == 4)
      putBoolean("isArmed", stateCode == 3)
      putBoolean("isWarming", stateCode == 2)
      putBoolean("didFinish", tele[6] > 0.5)
      putDouble("positionMs", posMs)
      putDouble("heardPositionMs", kotlin.math.max(0.0, posMs - outLatMs))
      putDouble("monotonicNowMs", tele[2])
      putDouble("outputLatencyMs", outLatMs)
      putDouble("playbackRate", tele[4])
      putString("engineName", AirBeatsOboeBridge.mapApiName(tele[5].toInt()))
      putDouble("durationMs", tele[7])
      if (tele.size >= 11) {
        putDouble("hwFramePosition", tele[8])
        putDouble("hwTimestampMs", tele[9])
        putDouble("framesWritten", tele[10])
      }
    }
    promise.resolve(map)
  }

  @ReactMethod
  fun computeFileSha256(filePathOrUri: String, promise: Promise) {
    ioExecutor.execute {
      try {
        val cleanPath = if (filePathOrUri.startsWith("file://")) {
          filePathOrUri.removePrefix("file://")
        } else {
          filePathOrUri
        }
        val file = File(cleanPath)
        val canonicalFile = file.canonicalPath
        val canonicalCache = reactContext.cacheDir.canonicalPath
        if (!file.exists() || !file.isFile || !canonicalFile.startsWith(canonicalCache)) {
          promise.reject("INVALID_HASH_PATH", "File must exist inside app cache directory.")
          return@execute
        }
        val md = MessageDigest.getInstance("SHA-256")
        val buf = ByteArray(16384)
        FileInputStream(file).use { fis ->
          while (true) {
            val read = fis.read(buf)
            if (read <= 0) break
            md.update(buf, 0, read)
          }
        }
        val digest = md.digest()
        val sb = StringBuilder(digest.size * 2)
        for (b in digest) {
          sb.append(String.format("%02x", b.toInt() and 0xFF))
        }
        promise.resolve(sb.toString())
      } catch (ex: Exception) {
        promise.reject("SHA256_FAILED", ex.message ?: "Unable to compute file SHA-256.")
      }
    }
  }

  @ReactMethod
  fun releaseNativeAudio(promise: Promise) {
    audioExecutor.execute {
      if (AirBeatsOboeBridge.nativeLoaded) {
        AirBeatsOboeBridge.nativeRelease()
      }
      promise.resolve(true)
    }
  }

  @ReactMethod
  fun startProgressiveCacheDownload(
    cacheKey: String,
    url: String,
    fileExt: String,
    thresholdPct: Int,
    promise: Promise
  ) {
    ioExecutor.execute {
      try {
        val res = progressiveDownloader.startOrAttachDownload(cacheKey, url, fileExt, thresholdPct)
        val map = Arguments.createMap().apply {
          putString("key", res.key)
          putString("playUri", res.playUri)
          putString("localFileUri", res.localFileUri)
          putInt("initialPct", res.initialPct)
          putBoolean("isCompleted", res.isCompleted)
          putDouble("expectedBytes", res.expectedBytes.toDouble())
          putString("chunkSource", res.chunkSource)
          putInt("peerChunksReceived", res.peerChunksReceived)
        }
        promise.resolve(map)
      } catch (ex: Exception) {
        promise.reject("PROGRESSIVE_CACHE_FAILED", ex.message ?: "Unable to stream-cache track.")
      }
    }
  }

  @ReactMethod
  fun updatePeerChunkAvailability(jsonPeers: String, promise: Promise) {
    ioExecutor.execute {
      progressiveDownloader.updatePeerAvailability(jsonPeers)
      promise.resolve(true)
    }
  }

  @ReactMethod
  fun ensureLoopbackProxyReady(rawKey: String, promise: Promise) {
    ioExecutor.execute {
      try {
        val (port, playUri) = progressiveDownloader.ensureLoopbackReady(rawKey)
        val map = Arguments.createMap().apply {
          putBoolean("ready", port > 0)
          putInt("port", port)
          putString("playUri", playUri)
          putString("localFileUri", if (playUri.startsWith("file://")) playUri else "")
        }
        promise.resolve(map)
      } catch (ex: Exception) {
        promise.reject("LOOPBACK_PROXY_ERROR", ex.message ?: "Unable to verify loopback proxy.")
      }
    }
  }

  @ReactMethod
  fun setActiveSyncSessionToken(sessionId: String, promise: Promise) {
    activeSessionToken = sessionId.trim()
    promise.resolve(true)
  }

  @ReactMethod
  fun configureShutdownSecurity(
    sessionId: String,
    sessionSecret: String,
    deviceId: String,
    role: String,
    promise: Promise
  ) {
    shutdownSessionId = sessionId.trim()
    shutdownSessionSecret = sessionSecret.trim()
    shutdownDeviceId = deviceId.trim()
    shutdownRole = role.trim().uppercase()
    promise.resolve(true)
  }

  private fun computeHmacSha256Hex(secret: String, data: String): String {
    val mac = Mac.getInstance("HmacSHA256")
    mac.init(SecretKeySpec(secret.toByteArray(StandardCharsets.UTF_8), "HmacSHA256"))
    val digest = mac.doFinal(data.toByteArray(StandardCharsets.UTF_8))
    val sb = StringBuilder(digest.size * 2)
    for (b in digest) {
      sb.append(String.format("%02x", b.toInt() and 0xFF))
    }
    return sb.toString()
  }

  private fun escapeJsonStr(raw: String): String =
    raw.replace("\\", "\\\\").replace("\"", "\\\"")

  private fun sendShutdownNoticeSynchronously() {
    if (!sessionActive.get() || peers.isEmpty()) return
    val sid = shutdownSessionId
    val sec = shutdownSessionSecret
    val devId = shutdownDeviceId
    val role = shutdownRole
    if (sid.isBlank() || sec.isBlank() || devId.isBlank()) return

    val pktType = if (role == "HOST") "HOST_END" else "PEER_LEAVE"
    val seqNum = terminationSeq.incrementAndGet()
    val ts = System.currentTimeMillis()
    val nonce = "bye-$ts-${System.nanoTime() and 0xFFFF}"
    val canonical = "{\"v\":1,\"sessionId\":\"${escapeJsonStr(sid)}\",\"senderId\":\"${escapeJsonStr(devId)}\",\"role\":\"${escapeJsonStr(role)}\",\"seq\":$seqNum,\"ts\":$ts,\"nonce\":\"$nonce\",\"type\":\"$pktType\",\"payload\":{\"reason\":\"App closed\"}}"
    val sig = try {
      computeHmacSha256Hex(sec, canonical)
    } catch (_: Exception) {
      return
    }
    val signedFrame = "{\"v\":1,\"sessionId\":\"${escapeJsonStr(sid)}\",\"senderId\":\"${escapeJsonStr(devId)}\",\"role\":\"${escapeJsonStr(role)}\",\"seq\":$seqNum,\"ts\":$ts,\"nonce\":\"$nonce\",\"type\":\"$pktType\",\"payload\":{\"reason\":\"App closed\"},\"sig\":\"$sig\"}"

    val latch = CountDownLatch(1)
    ioExecutor.execute {
      try {
        for ((_, channel) in peers.entries) {
          try {
            synchronized(channel.writer) {
              channel.writer.write(signedFrame)
              channel.writer.newLine()
              channel.writer.flush()
            }
          } catch (_: Exception) {
          }
        }
      } finally {
        latch.countDown()
      }
    }
    try {
      latch.await(220L, TimeUnit.MILLISECONDS)
    } catch (_: Exception) {
    }
  }

  fun performTaskTerminationCleanup() {
    sendShutdownNoticeSynchronously()
    stopInternalDiscovery()
    stopAllSyncSockets()
    try {
      progressiveDownloader.shutdown()
    } catch (_: Exception) {
    }
    if (AirBeatsOboeBridge.nativeLoaded) {
      try {
        AirBeatsOboeBridge.nativeRelease()
      } catch (_: Exception) {
      }
    }
  }

  override fun onHostResume() {
    // Keep foreground sync session active
  }

  override fun onHostPause() {
    // Minimized: intentionally keep hotspot sockets, UDP beacons, clock sync, and audio alive
  }

  override fun onHostDestroy() {
    performTaskTerminationCleanup()
  }

  @ReactMethod
  fun startHotspotHost(hostDisplayName: String, sessionId: String, promise: Promise) {
    stopAllSyncSockets()
    sessionActive.set(true)
    activeSessionToken = sessionId.trim()
    acquireLowLatencyWifiLock()
    chunkServer.start()
    AirBeatsSyncService.startOrUpdate(
      reactContext.applicationContext,
      "AirBeats Master Host Active",
      "Keeping Hotspot Wi-Fi playback aligned in background"
    )

    ioExecutor.execute {
      try {
        val srv = try {
          ServerSocket().apply {
            reuseAddress = true
            bind(InetSocketAddress(DEFAULT_TCP_PORT))
          }
        } catch (_: Exception) {
          ServerSocket(0).apply { reuseAddress = true }
        }

        tcpServerSocket = srv
        val boundPort = srv.localPort
        val interfaces = enumerateLanInterfaces()
        val hostIp = (interfaces.firstOrNull { it.isHotspotAp } ?: interfaces.firstOrNull())?.ip ?: ""
        val cleanName = hostDisplayName.ifBlank { getDeviceModelName() }

        startHostUdpBeacon(cleanName, sessionId, boundPort)
        startHostUdpClockResponder()
        emitSyncEvent("host_started", address = "$hostIp:$boundPort", name = cleanName)

        val result = Arguments.createMap().apply {
          putInt("port", boundPort)
          putString("hostIp", hostIp)
          putBoolean("hotspotActive", interfaces.any { it.isHotspotAp } || isHotspotEnabledOnWifiManager())
        }
        promise.resolve(result)

        while (sessionActive.get()) {
          val clientSocket = try {
            srv.accept()
          } catch (_: Exception) {
            break
          } ?: break

          val remoteIp = clientSocket.inetAddress?.hostAddress
          if (!sessionActive.get() || peers.size >= MAX_PEERS || !isPrivateLanIpv4(remoteIp)) {
            try {
              clientSocket.close()
            } catch (_: Exception) {
            }
            continue
          }

          clientSocket.tcpNoDelay = true
          clientSocket.keepAlive = true
          attachTcpPeerSocket(clientSocket)
        }
      } catch (ex: Exception) {
        if (sessionActive.get()) {
          emitSyncEvent("sync_error", payload = ex.message ?: "Host socket stopped.")
        }
        try {
          promise.reject("HOST_START_FAILED", ex.message ?: "Unable to start Hotspot Host server.")
        } catch (_: Exception) {
        }
      }
    }
  }

  private fun startHostUdpBeacon(hostName: String, sessionId: String, tcpPort: Int) {
    val payloadBytes = JSONObject().apply {
      put("magic", DISCOVERY_MAGIC)
      put("sessionId", sessionId)
      put("hostName", hostName)
      put("port", tcpPort)
    }.toString().toByteArray(StandardCharsets.UTF_8)

    try {
      hostBeaconSocket?.close()
    } catch (_: Exception) {
    }

    // 1. Periodic LAN broadcast beacon (every 1100 ms)
    ioExecutor.execute {
      var udpSock: DatagramSocket? = null
      try {
        udpSock = DatagramSocket(DISCOVERY_UDP_PORT).apply {
          reuseAddress = true
          broadcast = true
          soTimeout = 1000
        }
        hostBeaconSocket = udpSock

        // Reply immediately to direct unicast discovery probes from listeners on Hotspot
        ioExecutor.execute {
          val recvBuf = ByteArray(512)
          while (sessionActive.get() && !udpSock.isClosed) {
            try {
              val probePkt = DatagramPacket(recvBuf, recvBuf.size)
              udpSock.receive(probePkt)
              val msg = String(probePkt.data, 0, probePkt.length, StandardCharsets.UTF_8)
              val senderIp = probePkt.address?.hostAddress
              if (msg.contains(PROBE_MAGIC) && isPrivateLanIpv4(senderIp)) {
                val reply = DatagramPacket(payloadBytes, payloadBytes.size, probePkt.address, probePkt.port)
                udpSock.send(reply)
              }
            } catch (_: SocketTimeoutException) {
            } catch (_: Exception) {
              break
            }
          }
        }

        while (sessionActive.get() && !udpSock.isClosed) {
          val targets = mutableSetOf("255.255.255.255")
          enumerateLanInterfaces().forEach { info ->
            info.broadcastIp?.let { targets.add(it) }
          }
          for (dest in targets) {
            try {
              val addr = InetAddress.getByName(dest)
              udpSock.send(DatagramPacket(payloadBytes, payloadBytes.size, addr, DISCOVERY_UDP_PORT))
            } catch (_: Exception) {
            }
          }
          Thread.sleep(1100L)
        }
      } catch (_: Exception) {
      } finally {
        try {
          udpSock?.close()
        } catch (_: Exception) {
        }
      }
    }
  }

  @ReactMethod
  fun startHotspotDiscovery(promise: Promise) {
    stopInternalDiscovery()
    discoveryActive.set(true)

    try {
      val wifi = reactContext.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
      multicastLock = wifi?.createMulticastLock("AirBeatsDiscoveryLock")?.apply {
        setReferenceCounted(false)
        acquire()
      }
    } catch (_: Exception) {
    }

    emitSyncEvent("discovery_started")

    ioExecutor.execute {
      var sock: DatagramSocket? = null
      try {
        sock = DatagramSocket(null).apply {
          reuseAddress = true
          broadcast = true
          soTimeout = 1000
          bind(InetSocketAddress(DISCOVERY_UDP_PORT))
        }
        discoverySocket = sock

        // Send active unicast probe to the Wi-Fi DHCP gateway (Hotspot Host) + broadcast
        ioExecutor.execute {
          val probeBytes = PROBE_MAGIC.toByteArray(StandardCharsets.UTF_8)
          for (round in 0 until 4) {
            if (!discoveryActive.get() || sock.isClosed) break
            try {
              val gwIp = getWifiGatewayIpv4()
              if (gwIp != null && isPrivateLanIpv4(gwIp)) {
                sock.send(DatagramPacket(probeBytes, probeBytes.size, InetAddress.getByName(gwIp), DISCOVERY_UDP_PORT))
              }
              sock.send(DatagramPacket(probeBytes, probeBytes.size, InetAddress.getByName("255.255.255.255"), DISCOVERY_UDP_PORT))
            } catch (_: Exception) {
            }
            try {
              Thread.sleep(900L)
            } catch (_: Exception) {
            }
          }
        }

        val buf = ByteArray(1024)
        while (discoveryActive.get() && !sock.isClosed) {
          try {
            val dp = DatagramPacket(buf, buf.size)
            sock.receive(dp)
            val srcIp = dp.address?.hostAddress ?: continue
            if (!isPrivateLanIpv4(srcIp)) continue

            val text = String(dp.data, 0, dp.length, StandardCharsets.UTF_8)
            val obj = JSONObject(text)
            if (obj.optString("magic") != DISCOVERY_MAGIC) continue

            val port = obj.optInt("port", DEFAULT_TCP_PORT)
            if (port !in 1024..65535) continue

            val outJson = JSONObject().apply {
              put("address", "$srcIp:$port")
              put("hostIp", srcIp)
              put("port", port)
              put("hostName", obj.optString("hostName", "AirBeats Host"))
              put("sessionId", obj.optString("sessionId", ""))
              put("transport", "HOTSPOT_WIFI")
            }.toString()

            emitSyncEvent("host_discovered", address = "$srcIp:$port", name = obj.optString("hostName", "AirBeats Host"), payload = outJson)
          } catch (_: SocketTimeoutException) {
          } catch (_: Exception) {
            if (!discoveryActive.get()) break
          }
        }
      } catch (_: Exception) {
      } finally {
        try {
          sock?.close()
        } catch (_: Exception) {
        }
      }
    }

    val stopTask = Runnable {
      stopInternalDiscovery()
      emitSyncEvent("discovery_finished")
    }
    discoveryTimeoutRunnable = stopTask
    mainHandler.postDelayed(stopTask, 12_000L)
    promise.resolve(true)
  }

  @ReactMethod
  fun stopHotspotDiscovery(promise: Promise) {
    stopInternalDiscovery()
    emitSyncEvent("discovery_finished")
    promise.resolve(true)
  }

  private fun stopInternalDiscovery() {
    discoveryActive.set(false)
    discoveryTimeoutRunnable?.let { mainHandler.removeCallbacks(it) }
    discoveryTimeoutRunnable = null
    try {
      discoverySocket?.close()
    } catch (_: Exception) {
    }
    discoverySocket = null
    try {
      if (multicastLock?.isHeld == true) {
        multicastLock?.release()
      }
    } catch (_: Exception) {
    }
    multicastLock = null
  }

  @ReactMethod
  fun connectToHotspotHost(hostIpOrAddress: String, promise: Promise) {
    val trimmed = hostIpOrAddress.trim()
    val parts = trimmed.split(":")
    val ip = parts[0].trim()
    val port = if (parts.size > 1) parts[1].toIntOrNull() ?: DEFAULT_TCP_PORT else DEFAULT_TCP_PORT

    if (!isPrivateLanIpv4(ip) || port !in 1024..65535) {
      promise.reject(
        "INVALID_HOST_ADDR",
        "Host address must be a valid local Hotspot/Wi-Fi IPv4 address (192.168.x.x, 10.x.x.x, or 172.16-31.x.x)."
      )
      return
    }

    stopInternalDiscovery()
    stopAllSyncSockets()
    sessionActive.set(true)
    acquireLowLatencyWifiLock()

    ioExecutor.execute {
      try {
        val sock = Socket()
        sock.connect(InetSocketAddress(ip, port), 4500)
        sock.tcpNoDelay = true
        sock.keepAlive = true
        AirBeatsSyncService.startOrUpdate(
          reactContext.applicationContext,
          "AirBeats Sync Connected",
          "Connected to Master Host in background"
        )
        connectedLanIps.add(ip)
        chunkServer.start()
        startClientUdpClockListener(ip)
        attachTcpPeerSocket(sock, overrideKey = "$ip:$port")
        promise.resolve(true)
      } catch (ex: Exception) {
        sessionActive.set(false)
        promise.reject("HOTSPOT_CONNECT_FAILED", ex.message ?: "Unable to connect to Host at $ip:$port.")
      }
    }
  }

  private fun attachTcpPeerSocket(socket: Socket, overrideKey: String? = null) {
    val remoteIp = socket.inetAddress?.hostAddress ?: "0.0.0.0"
    val remotePort = socket.port
    val peerKey = overrideKey ?: "$remoteIp:$remotePort"
    val displayName = "Phone ($remoteIp)"
    val writer = BufferedWriter(OutputStreamWriter(socket.outputStream, StandardCharsets.UTF_8))
    val channel = PeerChannel(peerKey, displayName, socket, writer)
    peers[peerKey] = channel
    if (isPrivateLanIpv4(remoteIp)) connectedLanIps.add(remoteIp)
    emitSyncEvent("peer_connected", address = peerKey, name = displayName)

    ioExecutor.execute {
      try {
        val reader = BufferedReader(InputStreamReader(socket.inputStream, StandardCharsets.UTF_8), 8192)
        while (sessionActive.get()) {
          val line = reader.readLine() ?: break
          if (line.length > MAX_PACKET_BYTES) {
            continue
          }
          emitSyncEvent("packet_received", address = peerKey, name = displayName, payload = line)
        }
      } catch (_: Exception) {
      } finally {
        peers.remove(peerKey)
        if (remoteIp != clientClockHostIp) {
          connectedLanIps.remove(remoteIp)
        }
        try {
          socket.close()
        } catch (_: Exception) {
        }
        emitSyncEvent("peer_disconnected", address = peerKey, name = displayName)
      }
    }
  }

  @ReactMethod
  fun sendPacketToPeer(address: String, jsonLine: String, promise: Promise) {
    if (jsonLine.length > MAX_PACKET_BYTES) {
      promise.reject("SYNC_FRAME_TOO_LARGE", "Control packet exceeds maximum size.")
      return
    }
    val channel = peers[address]
    if (channel == null) {
      promise.resolve(false)
      return
    }
    ioExecutor.execute {
      try {
        synchronized(channel.writer) {
          channel.writer.write(jsonLine)
          channel.writer.newLine()
          channel.writer.flush()
        }
        promise.resolve(true)
      } catch (_: Exception) {
        peers.remove(address)
        try {
          channel.socket.close()
        } catch (_: Exception) {
        }
        emitSyncEvent("peer_disconnected", address = address, name = channel.name)
        promise.resolve(false)
      }
    }
  }

  @ReactMethod
  fun broadcastPacket(jsonLine: String, promise: Promise) {
    if (jsonLine.length > MAX_PACKET_BYTES) {
      promise.reject("SYNC_FRAME_TOO_LARGE", "Control packet exceeds maximum size.")
      return
    }
    ioExecutor.execute {
      for ((addr, channel) in peers.entries) {
        try {
          synchronized(channel.writer) {
            channel.writer.write(jsonLine)
            channel.writer.newLine()
            channel.writer.flush()
          }
        } catch (_: Exception) {
          peers.remove(addr)
          try {
            channel.socket.close()
          } catch (_: Exception) {
          }
          emitSyncEvent("peer_disconnected", address = addr, name = channel.name)
        }
      }
      promise.resolve(true)
    }
  }

  @ReactMethod
  fun disconnectPeer(address: String, promise: Promise) {
    val channel = peers.remove(address)
    if (channel != null) {
      try {
        channel.socket.close()
      } catch (_: Exception) {
      }
    }
    promise.resolve(true)
  }

  @ReactMethod
  fun stopSyncSession(promise: Promise) {
    stopAllSyncSockets()
    promise.resolve(true)
  }

  private fun stopAllSyncSockets() {
    sessionActive.set(false)
    activeSessionToken = ""
    shutdownSessionId = ""
    shutdownSessionSecret = ""
    shutdownDeviceId = ""
    shutdownRole = ""
    clientClockHostIp = ""
    releaseLowLatencyWifiLock()
    chunkServer.stop()
    AirBeatsSyncService.stop(reactContext.applicationContext)
    try {
      hostBeaconSocket?.close()
    } catch (_: Exception) {
    }
    hostBeaconSocket = null
    try {
      hostClockUdpSocket?.close()
    } catch (_: Exception) {
    }
    hostClockUdpSocket = null
    try {
      clientClockUdpSocket?.close()
    } catch (_: Exception) {
    }
    clientClockUdpSocket = null
    try {
      tcpServerSocket?.close()
    } catch (_: Exception) {
    }
    tcpServerSocket = null
    for ((_, channel) in peers.entries) {
      try {
        channel.socket.close()
      } catch (_: Exception) {
      }
    }
    peers.clear()
    connectedLanIps.clear()
  }

  @ReactMethod
  fun scanDownloadApks(promise: Promise) {
    ioExecutor.execute {
      try {
        val downloadsDir =
          Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
        val candidates = mutableListOf<File>()
        if (downloadsDir != null && downloadsDir.exists() && downloadsDir.isDirectory) {
          downloadsDir.listFiles()?.forEach { f ->
            if (f.isFile && f.canRead() && f.name.endsWith(".apk", ignoreCase = true) &&
              f.name.contains("airbeats", ignoreCase = true) && f.length() > 1_000_000L
            ) {
              candidates.add(f)
            }
          }
          val subDir = File(downloadsDir, "AirBeats")
          if (subDir.exists() && subDir.isDirectory) {
            subDir.listFiles()?.forEach { f ->
              if (f.isFile && f.canRead() && f.name.endsWith(".apk", ignoreCase = true) &&
                f.name.contains("airbeats", ignoreCase = true) && f.length() > 1_000_000L
              ) {
                candidates.add(f)
              }
            }
          }
        }

        val sorted = candidates.sortedByDescending { it.lastModified() }
        val resultArr = Arguments.createArray()
        for (file in sorted) {
          val item = Arguments.createMap().apply {
            putString("name", file.name)
            putString("path", file.canonicalPath)
            putDouble("sizeBytes", file.length().toDouble())
            putDouble("lastModifiedMs", file.lastModified().toDouble())
          }
          resultArr.pushMap(item)
        }
        promise.resolve(resultArr)
      } catch (_: Exception) {
        promise.resolve(Arguments.createArray())
      }
    }
  }

  @ReactMethod
  fun installApkUpdate(filePath: String, promise: Promise) {
    try {
      val downloadsRoot =
        Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
      val file = File(filePath)
      val canonicalFile = file.canonicalPath
      val canonicalDownloads = downloadsRoot.canonicalPath

      if (!file.exists() || !file.isFile || !canonicalFile.endsWith(".apk", ignoreCase = true) ||
        !canonicalFile.startsWith(canonicalDownloads)
      ) {
        promise.reject("INVALID_APK_PATH", "Selected APK must reside in the Downloads folder.")
        return
      }

      val authority = "${reactContext.packageName}.airbeatsprovider"
      val contentUri: Uri = FileProvider.getUriForFile(reactContext, authority, file)
      val intent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(contentUri, "application/vnd.android.package-archive")
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (ex: Exception) {
      promise.reject("APK_INSTALL_FAILED", ex.message ?: "Unable to launch package installer.")
    }
  }

  @ReactMethod
  fun openDownloadsFolder(promise: Promise) {
    try {
      val intent = Intent(DownloadManager.ACTION_VIEW_DOWNLOADS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (ex: Exception) {
      promise.reject("OPEN_DOWNLOADS_FAILED", ex.message)
    }
  }

  @ReactMethod
  fun writeDownloadsFile(fileName: String, content: String, mimeType: String, promise: Promise) {
    val cleanName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_").take(80).ifEmpty { "airbeats-export.txt" }
    val bytes = content.toByteArray(StandardCharsets.UTF_8)
    if (bytes.size > MAX_BACKUP_BYTES) {
      promise.reject("EXPORT_TOO_LARGE", "Export file exceeds 5 MB limit.")
      return
    }
    val safeMime = if (mimeType.contains("csv", ignoreCase = true)) "text/csv" else "application/json"

    ioExecutor.execute {
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          val resolver = reactContext.contentResolver
          val collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI
          val selection = "${MediaStore.MediaColumns.DISPLAY_NAME} = ?"
          resolver.delete(collection, selection, arrayOf(cleanName))

          val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, cleanName)
            put(MediaStore.MediaColumns.MIME_TYPE, safeMime)
            put(MediaStore.MediaColumns.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/AirBeats")
          }
          val uri = resolver.insert(collection, values)
            ?: throw IllegalStateException("Could not create file in Downloads.")
          resolver.openOutputStream(uri)?.use { os ->
            os.write(bytes)
            os.flush()
          }
          promise.resolve("Download/AirBeats/$cleanName")
        } else {
          val dir = File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
            "AirBeats"
          )
          if (!dir.exists()) dir.mkdirs()
          val outFile = File(dir, cleanName)
          outFile.writeBytes(bytes)
          promise.resolve(outFile.canonicalPath)
        }
      } catch (ex: Exception) {
        promise.reject("EXPORT_WRITE_FAILED", ex.message ?: "Unable to write file to Downloads.")
      }
    }
  }

  @ReactMethod
  fun writeDownloadsBackup(jsonContent: String, promise: Promise) {
    val bytes = jsonContent.toByteArray(StandardCharsets.UTF_8)
    if (bytes.size > MAX_BACKUP_BYTES) {
      promise.reject("BACKUP_TOO_LARGE", "Library backup exceeds 5 MB limit.")
      return
    }

    ioExecutor.execute {
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          val resolver = reactContext.contentResolver
          val collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI
          val selection = "${MediaStore.MediaColumns.DISPLAY_NAME} = ?"
          resolver.delete(collection, selection, arrayOf(BACKUP_FILE_NAME))

          val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, BACKUP_FILE_NAME)
            put(MediaStore.MediaColumns.MIME_TYPE, "application/json")
            put(
              MediaStore.MediaColumns.RELATIVE_PATH,
              "${Environment.DIRECTORY_DOWNLOADS}/AirBeats"
            )
          }
          val uri = resolver.insert(collection, values)
            ?: throw IllegalStateException("Could not create backup file in Downloads.")
          resolver.openOutputStream(uri)?.use { os ->
            os.write(bytes)
            os.flush()
          }
          promise.resolve("Download/AirBeats/$BACKUP_FILE_NAME")
        } else {
          val dir = File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
            "AirBeats"
          )
          if (!dir.exists()) dir.mkdirs()
          val outFile = File(dir, BACKUP_FILE_NAME)
          outFile.writeBytes(bytes)
          promise.resolve(outFile.canonicalPath)
        }
      } catch (ex: Exception) {
        promise.reject("BACKUP_WRITE_FAILED", ex.message ?: "Unable to write backup to Downloads.")
      }
    }
  }

  @ReactMethod
  fun readDownloadsBackup(promise: Promise) {
    ioExecutor.execute {
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          val resolver = reactContext.contentResolver
          val collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI
          val projection = arrayOf(MediaStore.MediaColumns._ID)
          val selection = "${MediaStore.MediaColumns.DISPLAY_NAME} = ?"
          resolver.query(collection, projection, selection, arrayOf(BACKUP_FILE_NAME), null)
            ?.use { cursor ->
              if (cursor.moveToFirst()) {
                val id = cursor.getLong(0)
                val uri = Uri.withAppendedPath(collection, id.toString())
                resolver.openInputStream(uri)?.use { stream ->
                  val text = stream.bufferedReader(StandardCharsets.UTF_8).readText()
                  if (text.length <= MAX_BACKUP_BYTES) {
                    promise.resolve(text)
                    return@execute
                  }
                }
              }
            }
        }
        val legacyFile = File(
          File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
            "AirBeats"
          ),
          BACKUP_FILE_NAME
        )
        if (legacyFile.exists() && legacyFile.canRead() && legacyFile.length() <= MAX_BACKUP_BYTES) {
          promise.resolve(legacyFile.readText(StandardCharsets.UTF_8))
          return@execute
        }
        promise.resolve(null)
      } catch (_: Exception) {
        promise.resolve(null)
      }
    }
  }

  override fun invalidate() {
    try {
      reactContext.removeLifecycleEventListener(this)
    } catch (_: Exception) {
    }
    if (activeInstance === this) {
      activeInstance = null
    }
    performTaskTerminationCleanup()
    super.invalidate()
  }
}
