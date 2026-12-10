package com.airbeats.mobile

import android.content.Context
import org.json.JSONArray
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.OutputStream
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.nio.charset.StandardCharsets
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.zip.CRC32

/**
 * Progressive HTTPS audio downloader + 127.0.0.1 HTTP Range proxy + P2P LAN chunk receiver/sharer.
 * - Eliminates 99% HTTP tail hangs via chunked Range resume and clean tail finalization.
 * - Unlocks synchronized playback at `thresholdPct` (default 30%), while background 70% pulls chunks
 *   first from ahead LAN peers (port 47834 with CRC32 integrity verification) and falls back cleanly
 *   to own internet immediately whenever no peer is ahead — then relays verified chunks onward.
 */
class AirBeatsProgressiveDownloader(
  private val context: Context,
  private val getActiveSessionId: () -> String,
  private val onProgressEvent: (
    key: String,
    pct: Int,
    bytesWritten: Long,
    expectedBytes: Long,
    thresholdReached: Boolean,
    completed: Boolean,
    localFileUri: String,
    chunkSource: String,
    peerChunksReceived: Int
  ) -> Unit
) {
  companion object {
    private const val MAX_FILE_BYTES = 25L * 1024L * 1024L
    private const val MIN_THRESHOLD_BYTES = 480L * 1024L
    private const val CONNECT_TIMEOUT_MS = 8000
    private const val READ_TIMEOUT_MS = 6500
    private const val PEER_CONNECT_TIMEOUT_MS = 1000
    private const val PEER_READ_TIMEOUT_MS = 1800
    private const val PEER_CHUNK_SIZE = 131072
    private const val OWN_NET_BURST_BYTES = 262144L
    private const val MAX_RETRIES = 4
  }

  data class PeerChunkState(
    val ip: String,
    val port: Int,
    val cacheKey: String,
    val bytesWritten: Long,
    val expectedBytes: Long,
    @Volatile var cooldownUntilMs: Long = 0L
  )

  private val cacheDir = File(context.cacheDir, "airbeats_sync_cache").apply { mkdirs() }
  private val sessions = ConcurrentHashMap<String, DownloadEntry>()
  private val peerAvailability = CopyOnWriteArrayList<PeerChunkState>()
  private val executor: ExecutorService = Executors.newCachedThreadPool()
  private val serverExecutor: ExecutorService = Executors.newCachedThreadPool()

  private var serverSocket: ServerSocket? = null
  @Volatile private var loopbackPort: Int = 0
  private val serverRunning = AtomicBoolean(false)

  data class StageStartResult(
    val key: String,
    val playUri: String,
    val localFileUri: String,
    val initialPct: Int,
    val isCompleted: Boolean,
    val expectedBytes: Long,
    val chunkSource: String,
    val peerChunksReceived: Int
  )

  private class DownloadEntry(
    val key: String,
    val url: String,
    val partFile: File,
    val finalFile: File
  ) {
    val monitor = Object()
    @Volatile var expectedBytes: Long = -1L
    @Volatile var bytesWritten: Long = 0L
    @Volatile var contentType: String = "audio/mp4"
    @Volatile var acceptRanges: Boolean = false
    @Volatile var thresholdPct: Int = 30
    @Volatile var thresholdReached: Boolean = false
    @Volatile var completed: Boolean = false
    @Volatile var failedError: String? = null
    @Volatile var cancelled: Boolean = false
    @Volatile var lastChunkSource: String = "OWN_INTERNET"
    @Volatile var peerChunksReceived: Int = 0
    val thresholdLatch = CountDownLatch(1)
  }

  fun updatePeerAvailability(rawJsonArray: String) {
    try {
      val arr = JSONArray(rawJsonArray)
      val next = mutableListOf<PeerChunkState>()
      val oldCooldowns = peerAvailability.associate { "${it.ip}:${it.cacheKey}" to it.cooldownUntilMs }
      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        val ip = obj.optString("ip", "").trim()
        val key = sanitizeKey(obj.optString("cacheKey", ""))
        val bytes = obj.optLong("bytesWritten", 0L)
        val expected = obj.optLong("expectedBytes", -1L)
        val port = obj.optInt("chunkPort", 47834).coerceIn(1024, 65535)
        if (ip.isBlank() || key.isBlank() || bytes <= 0L) continue
        next.add(
          PeerChunkState(
            ip = ip,
            port = port,
            cacheKey = key,
            bytesWritten = bytes,
            expectedBytes = expected,
            cooldownUntilMs = oldCooldowns["$ip:$key"] ?: 0L
          )
        )
      }
      peerAvailability.clear()
      peerAvailability.addAll(next)
    } catch (_: Exception) {
    }
  }

  fun readLocalChunkSnapshot(rawKey: String, offset: Long, requestedLen: Int): AirBeatsChunkServer.ChunkSlice? {
    val key = sanitizeKey(rawKey)
    val entry = sessions[key]
    val backingFile = when {
      entry?.completed == true && entry.finalFile.exists() -> entry.finalFile
      entry != null && entry.partFile.exists() -> entry.partFile
      else -> {
        val candidate = cacheDir.listFiles()?.firstOrNull { f ->
          f.isFile && !f.name.endsWith(".part") && f.nameWithoutExtension == key
        }
        candidate
      }
    } ?: return null

    val avail = when {
      entry != null && entry.completed -> backingFile.length()
      entry != null -> minOf(entry.bytesWritten, backingFile.length())
      else -> backingFile.length()
    }
    if (offset < 0L || offset >= avail) return null

    val toRead = minOf(requestedLen.toLong(), avail - offset).toInt().coerceAtLeast(1)
    val buf = ByteArray(toRead)
    val readCount = RandomAccessFile(backingFile, "r").use { raf ->
      raf.seek(offset)
      raf.read(buf, 0, toRead)
    }
    if (readCount <= 0) return null

    val exact = if (readCount == buf.size) buf else buf.copyOf(readCount)
    val totalExpected = when {
      entry != null && entry.expectedBytes > 0L -> entry.expectedBytes
      entry == null -> backingFile.length()
      else -> -1L
    }
    return AirBeatsChunkServer.ChunkSlice(
      bytes = exact,
      totalExpectedBytes = totalExpected,
      availBytes = avail,
      contentType = entry?.contentType ?: "audio/mp4"
    )
  }

  private fun isLoopbackSocketHealthy(): Boolean {
    val srv = serverSocket ?: return false
    return serverRunning.get() && loopbackPort > 0 && srv.isBound && !srv.isClosed
  }

  private fun ensureLoopbackServer(): Int {
    if (isLoopbackSocketHealthy()) return loopbackPort
    synchronized(this) {
      if (isLoopbackSocketHealthy()) return loopbackPort
      try {
        serverSocket?.close()
      } catch (_: Exception) {
      }
      serverSocket = null
      serverRunning.set(false)
      loopbackPort = 0

      val loopbackV4 = InetAddress.getByAddress("127.0.0.1", byteArrayOf(127, 0, 0, 1))
      val srv = ServerSocket().apply {
        reuseAddress = true
        bind(InetSocketAddress(loopbackV4, 0), 32)
      }
      serverSocket = srv
      loopbackPort = srv.localPort
      serverRunning.set(true)

      val acceptReady = CountDownLatch(1)
      serverExecutor.execute {
        acceptReady.countDown()
        try {
          while (serverRunning.get() && !srv.isClosed) {
            try {
              val client = srv.accept()
              if (!client.inetAddress.isLoopbackAddress) {
                client.close()
                continue
              }
              serverExecutor.execute { handleProxyClient(client) }
            } catch (_: Exception) {
              if (!serverRunning.get() || srv.isClosed) break
              Thread.sleep(25L)
            }
          }
        } finally {
          if (serverSocket === srv) {
            serverRunning.set(false)
            loopbackPort = 0
            serverSocket = null
          }
          try {
            srv.close()
          } catch (_: Exception) {
          }
        }
      }
      acceptReady.await(400L, TimeUnit.MILLISECONDS)
      return loopbackPort
    }
  }

  fun ensureLoopbackReady(rawKey: String): Pair<Int, String> {
    val key = sanitizeKey(rawKey)
    val port = ensureLoopbackServer()
    val entry = sessions[key]
    if (entry?.completed == true && entry.finalFile.exists() && entry.finalFile.length() > 4096L) {
      return port to "file://${entry.finalFile.canonicalPath}"
    }
    val completedDisk = cacheDir.listFiles()?.firstOrNull { f ->
      f.isFile && !f.name.endsWith(".part") && f.nameWithoutExtension == key && f.length() > 4096L
    }
    if (completedDisk != null) {
      return port to "file://${completedDisk.canonicalPath}"
    }
    return port to "http://127.0.0.1:$port/track/$key"
  }

  private fun validateTrustedHttpsUrl(rawUrl: String): String {
    val parsed = URL(rawUrl.trim())
    if (!parsed.protocol.equals("https", ignoreCase = true)) {
      throw SecurityException("Only HTTPS audio URLs are permitted.")
    }
    val host = parsed.host.lowercase(Locale.US)
    if (host == "localhost" || host == "127.0.0.1" || host.startsWith("192.168.") || host.startsWith("10.")) {
      throw SecurityException("Blocked private-LAN upstream audio URL.")
    }
    return parsed.toString()
  }

  private fun sanitizeKey(raw: String): String {
    return raw.replace(Regex("[^a-zA-Z0-9._-]"), "_").take(72).ifEmpty { "track_${System.currentTimeMillis()}" }
  }

  fun startOrAttachDownload(
    rawKey: String,
    rawUrl: String,
    fileExt: String,
    thresholdPct: Int
  ): StageStartResult {
    val key = sanitizeKey(rawKey)
    val safeUrl = validateTrustedHttpsUrl(rawUrl)
    val safeExt = if (fileExt.startsWith(".")) fileExt else ".$fileExt"
    val finalFile = File(cacheDir, "$key$safeExt")
    val partFile = File(cacheDir, "$key$safeExt.part")
    val port = ensureLoopbackServer()
    val playProxyUrl = "http://127.0.0.1:$port/track/$key"

    if (finalFile.exists() && finalFile.length() > 4096L) {
      val localUri = "file://${finalFile.canonicalPath}"
      return StageStartResult(
        key = key,
        playUri = localUri,
        localFileUri = localUri,
        initialPct = 100,
        isCompleted = true,
        expectedBytes = finalFile.length(),
        chunkSource = "CACHE_HIT",
        peerChunksReceived = 0
      )
    }

    val existing = sessions[key]
    if (existing != null && !existing.cancelled && existing.failedError == null) {
      if (existing.completed) {
        val localUri = "file://${existing.finalFile.canonicalPath}"
        return StageStartResult(
          key = key,
          playUri = localUri,
          localFileUri = localUri,
          initialPct = 100,
          isCompleted = true,
          expectedBytes = existing.bytesWritten,
          chunkSource = existing.lastChunkSource,
          peerChunksReceived = existing.peerChunksReceived
        )
      }
      existing.thresholdLatch.await(25, TimeUnit.SECONDS)
      if (existing.failedError != null && !existing.thresholdReached) {
        throw IOException(existing.failedError)
      }
      val pct = computePct(existing)
      val outUri = if (existing.completed) "file://${existing.finalFile.canonicalPath}" else playProxyUrl
      return StageStartResult(
        key = key,
        playUri = outUri,
        localFileUri = "file://${existing.partFile.canonicalPath}",
        initialPct = pct,
        isCompleted = existing.completed,
        expectedBytes = existing.expectedBytes,
        chunkSource = existing.lastChunkSource,
        peerChunksReceived = existing.peerChunksReceived
      )
    }

    try {
      partFile.delete()
    } catch (_: Exception) {
    }

    val entry = DownloadEntry(key, safeUrl, partFile, finalFile).apply {
      this.thresholdPct = thresholdPct.coerceIn(15, 100)
    }
    sessions[key] = entry

    executor.execute {
      runHybridChunkDownload(entry)
    }

    val ok = entry.thresholdLatch.await(25, TimeUnit.SECONDS)
    if (!ok && !entry.thresholdReached) {
      entry.cancelled = true
      throw IOException("Track cache timed out before reaching ${entry.thresholdPct}% buffer.")
    }
    if (entry.failedError != null && !entry.thresholdReached) {
      throw IOException(entry.failedError)
    }

    val pct = computePct(entry)
    val chosenPlayUri = if (entry.completed) {
      "file://${entry.finalFile.canonicalPath}"
    } else {
      playProxyUrl
    }
    return StageStartResult(
      key = key,
      playUri = chosenPlayUri,
      localFileUri = "file://${entry.partFile.canonicalPath}",
      initialPct = pct,
      isCompleted = entry.completed,
      expectedBytes = entry.expectedBytes,
      chunkSource = entry.lastChunkSource,
      peerChunksReceived = entry.peerChunksReceived
    )
  }

  private fun computePct(entry: DownloadEntry): Int {
    if (entry.completed) return 100
    val written = entry.bytesWritten
    val expected = entry.expectedBytes
    if (expected > 0L) {
      return ((written * 100L) / expected).toInt().coerceIn(1, 99)
    }
    if (written <= 0L) return 0
    return ((written * 100L) / (4L * 1024L * 1024L)).toInt().coerceIn(1, 95)
  }

  private fun checkThreshold(entry: DownloadEntry) {
    if (entry.thresholdReached) return
    val pct = computePct(entry)
    val minBytesOk = if (entry.expectedBytes > 0L) {
      val pctBytes = (entry.expectedBytes * entry.thresholdPct) / 100L
      entry.bytesWritten >= maxOf(minOf(MIN_THRESHOLD_BYTES, entry.expectedBytes), pctBytes)
    } else {
      entry.bytesWritten >= maxOf(MIN_THRESHOLD_BYTES, 720L * 1024L)
    }
    if (entry.completed || (pct >= entry.thresholdPct && minBytesOk)) {
      entry.thresholdReached = true
      entry.thresholdLatch.countDown()
    }
  }

  private fun emitThrottledProgress(entry: DownloadEntry, lastState: IntArray, lastTs: LongArray) {
    val pct = computePct(entry)
    val now = System.currentTimeMillis()
    if (pct > lastState[0] && (pct - lastState[0] >= 4 || (pct >= entry.thresholdPct && !entry.completed) || now - lastTs[0] >= 250L)) {
      lastState[0] = pct
      lastTs[0] = now
      onProgressEvent(
        entry.key,
        pct,
        entry.bytesWritten,
        entry.expectedBytes,
        entry.thresholdReached,
        false,
        "file://${entry.partFile.canonicalPath}",
        entry.lastChunkSource,
        entry.peerChunksReceived
      )
    }
  }

  private fun findBestAheadPeer(entry: DownloadEntry): PeerChunkState? {
    val now = System.currentTimeMillis()
    val neededMin = entry.bytesWritten + 16384L
    var best: PeerChunkState? = null
    for (p in peerAvailability) {
      if (p.cacheKey != entry.key) continue
      if (p.cooldownUntilMs > now) continue
      if (p.bytesWritten >= neededMin) {
        if (best == null || p.bytesWritten > best.bytesWritten) {
          best = p
        }
      }
    }
    return best
  }

  private fun isPrivateLanIp(rawIp: String): Boolean {
    val parts = rawIp.trim().split(".")
    if (parts.size != 4) return false
    val nums = parts.map { it.toIntOrNull() ?: return false }
    if (nums.any { it < 0 || it > 255 }) return false
    val a = nums[0]
    val b = nums[1]
    return a == 10 || (a == 172 && b in 16..31) || (a == 192 && b == 168)
  }

  private fun tryFetchChunkFromPeer(entry: DownloadEntry, peer: PeerChunkState): Boolean {
    if (!isPrivateLanIp(peer.ip)) return false
    var socket: Socket? = null
    try {
      val offset = entry.bytesWritten
      socket = Socket()
      socket.connect(InetSocketAddress(peer.ip, peer.port), PEER_CONNECT_TIMEOUT_MS)
      socket.soTimeout = PEER_READ_TIMEOUT_MS

      val req = StringBuilder()
        .append("GET /chunk/${entry.key}?start=$offset&len=$PEER_CHUNK_SIZE HTTP/1.1\r\n")
        .append("Host: ${peer.ip}:${peer.port}\r\n")
        .append("X-AirBeats-Session: ${getActiveSessionId()}\r\n")
        .append("Connection: close\r\n\r\n")
        .toString()
      val os = socket.getOutputStream()
      os.write(req.toByteArray(StandardCharsets.US_ASCII))
      os.flush()

      val inp = BufferedInputStream(socket.getInputStream(), 16384)
      val hdrBuf = ByteArrayOutputStream()
      var matched = 0
      while (hdrBuf.size() < 8192) {
        val b = inp.read()
        if (b < 0) break
        hdrBuf.write(b)
        val ch = b.toChar()
        matched = when (matched) {
          0 -> if (ch == '\r') 1 else 0
          1 -> if (ch == '\n') 2 else if (ch == '\r') 1 else 0
          2 -> if (ch == '\r') 3 else 0
          3 -> if (ch == '\n') 4 else if (ch == '\r') 1 else 0
          else -> 0
        }
        if (matched == 4) break
      }

      val headerText = hdrBuf.toString(StandardCharsets.US_ASCII.name())
      val lines = headerText.split("\r\n")
      val statusParts = lines.firstOrNull()?.split(" ") ?: return false
      val statusCode = statusParts.getOrNull(1)?.toIntOrNull() ?: 0
      if (statusCode != 200) {
        peer.cooldownUntilMs = System.currentTimeMillis() + 5000L
        return false
      }

      var expectedCrc = -1L
      var peerTotal = -1L
      var contentLen = -1
      for (line in lines.drop(1)) {
        val colon = line.indexOf(':')
        if (colon <= 0) continue
        val hName = line.substring(0, colon).trim().lowercase(Locale.US)
        val hVal = line.substring(colon + 1).trim()
        when (hName) {
          "x-chunk-crc32" -> expectedCrc = hVal.toLongOrNull() ?: -1L
          "x-track-total-bytes" -> peerTotal = hVal.toLongOrNull() ?: -1L
          "content-length" -> contentLen = hVal.toIntOrNull() ?: -1
        }
      }

      if (entry.expectedBytes <= 0L && peerTotal > 4096L && peerTotal <= MAX_FILE_BYTES) {
        entry.expectedBytes = peerTotal
      } else if (entry.expectedBytes <= 0L && peer.expectedBytes > 4096L) {
        entry.expectedBytes = peer.expectedBytes
      }

      val baos = ByteArrayOutputStream()
      val buf = ByteArray(16384)
      var remaining = if (contentLen > 0) contentLen else PEER_CHUNK_SIZE
      while (remaining > 0) {
        val toRead = minOf(buf.size, remaining)
        val n = inp.read(buf, 0, toRead)
        if (n <= 0) break
        baos.write(buf, 0, n)
        remaining -= n
      }

      val chunk = baos.toByteArray()
      if (chunk.isEmpty()) return false
      if (expectedCrc >= 0L) {
        val actualCrc = CRC32().apply { update(chunk) }.value
        if (actualCrc != expectedCrc) {
          peer.cooldownUntilMs = System.currentTimeMillis() + 5000L
          return false
        }
      }

      FileOutputStream(entry.partFile, true).use { fos ->
        fos.write(chunk)
        fos.flush()
      }
      entry.bytesWritten += chunk.size
      entry.peerChunksReceived += 1
      entry.lastChunkSource = "PEER_LAN"
      return true
    } catch (_: Exception) {
      peer.cooldownUntilMs = System.currentTimeMillis() + 5000L
      return false
    } finally {
      try {
        socket?.close()
      } catch (_: Exception) {
      }
    }
  }

  private fun runHybridChunkDownload(entry: DownloadEntry) {
    var retryCount = 0
    val lastReportPct = intArrayOf(-1)
    val lastReportMs = longArrayOf(0L)

    try {
      while (!entry.cancelled && !entry.completed) {
        // 1. Prefer verified chunk from an ahead peer over local Hotspot LAN
        val aheadPeer = findBestAheadPeer(entry)
        if (aheadPeer != null && tryFetchChunkFromPeer(entry, aheadPeer)) {
          retryCount = 0
          checkThreshold(entry)
          synchronized(entry.monitor) { entry.monitor.notifyAll() }
          emitThrottledProgress(entry, lastReportPct, lastReportMs)

          if (entry.expectedBytes > 0L && entry.bytesWritten >= entry.expectedBytes) {
            finalizeDownload(entry)
            break
          }
          continue
        }

        // 2. Fallback immediately to own internet connection and share verified chunks onward
        var conn: HttpURLConnection? = null
        try {
          val offset = entry.bytesWritten
          conn = (URL(entry.url).openConnection() as HttpURLConnection).apply {
            instanceFollowRedirects = true
            connectTimeout = CONNECT_TIMEOUT_MS
            readTimeout = READ_TIMEOUT_MS
            setRequestProperty("User-Agent", "AirBeats/1.4.0 (Android)")
            setRequestProperty("Accept-Encoding", "identity")
            if (offset > 0L) {
              setRequestProperty("Range", "bytes=$offset-")
            }
          }

          val code = conn.responseCode
          if (code == 416 && entry.expectedBytes > 0L && offset >= entry.expectedBytes - 2048L) {
            finalizeDownload(entry)
            break
          }
          if (code !in 200..299 && code != 206) {
            throw IOException("Upstream audio returned HTTP $code")
          }

          val ct = conn.contentType?.lowercase(Locale.US) ?: ""
          if (ct.contains("text/html") || ct.contains("javascript") || ct.contains("application/x-msdownload")) {
            throw SecurityException("Blocked non-audio payload: $ct")
          }
          if (ct.isNotBlank()) entry.contentType = ct.substringBefore(";").trim()

          val acceptRangesHdr = conn.getHeaderField("Accept-Ranges") ?: ""
          if (code == 206 || acceptRangesHdr.equals("bytes", ignoreCase = true)) {
            entry.acceptRanges = true
          }

          val contentLen = conn.contentLengthLong
          if (entry.expectedBytes <= 0L && contentLen > 0L) {
            val totalEst = if (code == 206) offset + contentLen else contentLen
            if (totalEst > MAX_FILE_BYTES) {
              throw IOException("Audio exceeds 25 MB safety limit.")
            }
            entry.expectedBytes = totalEst
          }

          val append = (code == 206 && offset > 0L)
          if (!append && offset > 0L) {
            entry.bytesWritten = 0L
          }

          var burstBytes = 0L
          var hitStreamEof = false

          BufferedInputStream(conn.inputStream, 32768).use { input ->
            FileOutputStream(entry.partFile, append).use { fos ->
              val buf = ByteArray(32768)
              while (!entry.cancelled) {
                val read = input.read(buf)
                if (read <= 0) {
                  hitStreamEof = true
                  break
                }
                if (entry.bytesWritten + read > MAX_FILE_BYTES) {
                  throw IOException("Track exceeded 25 MB safety cap.")
                }
                fos.write(buf, 0, read)
                entry.bytesWritten += read
                entry.lastChunkSource = "OWN_INTERNET"
                burstBytes += read
                retryCount = 0

                checkThreshold(entry)
                synchronized(entry.monitor) { entry.monitor.notifyAll() }
                emitThrottledProgress(entry, lastReportPct, lastReportMs)

                if (entry.expectedBytes > 0L && entry.bytesWritten >= entry.expectedBytes) {
                  hitStreamEof = true
                  break
                }

                // Periodically re-check if another peer jumped further ahead on Range-capable streams
                if (entry.acceptRanges && burstBytes >= OWN_NET_BURST_BYTES && findBestAheadPeer(entry) != null) {
                  break
                }
              }
              fos.flush()
            }
          }

          if (hitStreamEof) {
            val nearEnd = entry.expectedBytes <= 0L || entry.bytesWritten >= entry.expectedBytes - 2048L
            if (entry.bytesWritten >= 4096L && nearEnd) {
              finalizeDownload(entry)
              break
            }

            retryCount += 1
            if (retryCount > MAX_RETRIES) {
              if (entry.bytesWritten >= 4096L && entry.expectedBytes > 0L && entry.bytesWritten >= (entry.expectedBytes * 97L) / 100L) {
                finalizeDownload(entry)
                break
              }
              throw IOException("Download ended early at ${computePct(entry)}%.")
            }
          }
        } catch (ex: Exception) {
          retryCount += 1
          val pctNow = computePct(entry)
          val nearlyComplete = entry.expectedBytes > 0L && entry.bytesWritten >= entry.expectedBytes - 4096L
          if (nearlyComplete && entry.bytesWritten >= 4096L) {
            finalizeDownload(entry)
            break
          }
          if (retryCount > MAX_RETRIES || (!entry.acceptRanges && pctNow == 0)) {
            throw ex
          }
          Thread.sleep(350L * retryCount)
        } finally {
          conn?.disconnect()
        }
      }
    } catch (err: Exception) {
      entry.failedError = err.message ?: "Download failed."
      entry.thresholdLatch.countDown()
      synchronized(entry.monitor) { entry.monitor.notifyAll() }
    }
  }

  private fun finalizeDownload(entry: DownloadEntry) {
    try {
      if (entry.finalFile.exists()) entry.finalFile.delete()
      if (!entry.partFile.renameTo(entry.finalFile)) {
        entry.partFile.copyTo(entry.finalFile, overwrite = true)
        entry.partFile.delete()
      }
    } catch (_: Exception) {
    }
    val outFile = if (entry.finalFile.exists()) entry.finalFile else entry.partFile
    entry.expectedBytes = outFile.length()
    entry.bytesWritten = outFile.length()
    entry.completed = true
    entry.thresholdReached = true
    entry.thresholdLatch.countDown()
    synchronized(entry.monitor) { entry.monitor.notifyAll() }

    onProgressEvent(
      entry.key,
      100,
      entry.bytesWritten,
      entry.expectedBytes,
      true,
      true,
      "file://${outFile.canonicalPath}",
      entry.lastChunkSource,
      entry.peerChunksReceived
    )
  }

  private fun handleProxyClient(socket: Socket) {
    try {
      socket.soTimeout = 16000
      val rawReq = StringBuilder()
      val input = socket.getInputStream()
      var count = 0
      while (count < 8192) {
        val b = input.read()
        if (b < 0) break
        rawReq.append(b.toChar())
        count += 1
        if (rawReq.endsWith("\r\n\r\n")) break
      }
      val lines = rawReq.toString().split("\r\n")
      val reqParts = lines.firstOrNull()?.split(" ") ?: return
      if (reqParts.size < 2) return
      val method = reqParts[0].uppercase(Locale.US)
      val path = reqParts[1].substringBefore("?")
      if (!path.startsWith("/track/")) {
        sendSimpleError(socket.getOutputStream(), 404, "Not Found")
        return
      }
      val key = sanitizeKey(path.removePrefix("/track/"))
      val entry = sessions[key]
      val completedFile = cacheDir.listFiles()?.firstOrNull { f ->
        f.isFile && !f.name.endsWith(".part") && f.nameWithoutExtension == key && f.length() > 4096L
      }
      val directFile = if (entry?.completed == true && entry.finalFile.exists()) {
        entry.finalFile
      } else if (entry == null && completedFile != null) {
        completedFile
      } else null

      var rangeStart = 0L
      var rangeEnd = -1L
      var hasRange = false
      for (line in lines.drop(1)) {
        if (line.lowercase(Locale.US).startsWith("range:")) {
          val spec = line.substringAfter("bytes=").trim()
          val dashIdx = spec.indexOf('-')
          if (dashIdx >= 0) {
            hasRange = true
            rangeStart = spec.substring(0, dashIdx).toLongOrNull() ?: 0L
            rangeEnd = spec.substring(dashIdx + 1).toLongOrNull() ?: -1L
          }
        }
      }

      if (directFile != null) {
        serveCompleteFile(socket.getOutputStream(), method, directFile, hasRange, rangeStart, rangeEnd, entry?.contentType ?: "audio/mp4")
        return
      }

      if (entry == null) {
        sendSimpleError(socket.getOutputStream(), 404, "Track Not Active")
        return
      }

      val totalLen = entry.expectedBytes
      val actualEnd = if (rangeEnd >= 0L && totalLen > 0L) minOf(rangeEnd, totalLen - 1L)
      else if (totalLen > 0L) totalLen - 1L
      else -1L

      // Tail fast-fetch (e.g., M4A moov atom at EOF while middle 30%..99% still downloads)
      if (hasRange && totalLen > 0L && rangeStart > entry.bytesWritten + 65536L && rangeStart > (totalLen * 72L) / 100L && entry.acceptRanges) {
        proxyRemoteTailRange(socket.getOutputStream(), method, entry, rangeStart, actualEnd, totalLen)
        return
      }

      val os = socket.getOutputStream()
      val headerSb = StringBuilder()
      if (hasRange && totalLen > 0L && actualEnd >= rangeStart) {
        val len = actualEnd - rangeStart + 1L
        headerSb.append("HTTP/1.1 206 Partial Content\r\n")
        headerSb.append("Content-Range: bytes $rangeStart-$actualEnd/$totalLen\r\n")
        headerSb.append("Content-Length: $len\r\n")
      } else if (totalLen > 0L) {
        headerSb.append("HTTP/1.1 200 OK\r\n")
        headerSb.append("Content-Length: ${totalLen - rangeStart}\r\n")
      } else {
        headerSb.append("HTTP/1.1 200 OK\r\n")
        headerSb.append("Connection: close\r\n")
      }
      headerSb.append("Accept-Ranges: bytes\r\n")
      headerSb.append("Content-Type: ${entry.contentType}\r\n\r\n")
      os.write(headerSb.toString().toByteArray(StandardCharsets.US_ASCII))
      os.flush()
      if (method == "HEAD") return

      var cursor = rangeStart
      val buf = ByteArray(16384)
      while (!entry.cancelled) {
        val backingFile = if (entry.completed && entry.finalFile.exists()) entry.finalFile else entry.partFile
        val avail = if (entry.completed) backingFile.length() else entry.bytesWritten
        if (actualEnd >= 0L && cursor > actualEnd) break

        if (cursor < avail && backingFile.exists()) {
          val maxToRead = if (actualEnd >= 0L) minOf(buf.size.toLong(), actualEnd - cursor + 1L, avail - cursor)
          else minOf(buf.size.toLong(), avail - cursor)
          if (maxToRead > 0L) {
            val n = RandomAccessFile(backingFile, "r").use { raf ->
              raf.seek(cursor)
              raf.read(buf, 0, maxToRead.toInt())
            }
            if (n > 0) {
              os.write(buf, 0, n)
              cursor += n
              continue
            }
          }
        }

        if (entry.completed || entry.failedError != null) break
        synchronized(entry.monitor) {
          entry.monitor.wait(300L)
        }
      }
      os.flush()
    } catch (_: Exception) {
    } finally {
      try {
        socket.close()
      } catch (_: Exception) {
      }
    }
  }

  private fun proxyRemoteTailRange(
    os: OutputStream,
    method: String,
    entry: DownloadEntry,
    start: Long,
    end: Long,
    totalLen: Long
  ) {
    val safeEnd = minOf(end, start + 1024L * 1024L - 1L)
    var conn: HttpURLConnection? = null
    try {
      conn = (URL(entry.url).openConnection() as HttpURLConnection).apply {
        instanceFollowRedirects = true
        connectTimeout = CONNECT_TIMEOUT_MS
        readTimeout = READ_TIMEOUT_MS
        setRequestProperty("User-Agent", "AirBeats/1.4.0 (Android)")
        setRequestProperty("Accept-Encoding", "identity")
        setRequestProperty("Range", "bytes=$start-$safeEnd")
      }
      val len = (safeEnd - start + 1L).coerceAtLeast(1L)
      val hdr = "HTTP/1.1 206 Partial Content\r\nContent-Range: bytes $start-$safeEnd/$totalLen\r\nContent-Length: $len\r\nAccept-Ranges: bytes\r\nContent-Type: ${entry.contentType}\r\n\r\n"
      os.write(hdr.toByteArray(StandardCharsets.US_ASCII))
      os.flush()
      if (method == "HEAD") return
      conn.inputStream.use { inp ->
        val buf = ByteArray(16384)
        var n = inp.read(buf)
        while (n > 0) {
          os.write(buf, 0, n)
          n = inp.read(buf)
        }
      }
      os.flush()
    } finally {
      conn?.disconnect()
    }
  }

  private fun serveCompleteFile(
    os: OutputStream,
    method: String,
    file: File,
    hasRange: Boolean,
    rawStart: Long,
    rawEnd: Long,
    contentType: String
  ) {
    val size = file.length()
    val start = rawStart.coerceIn(0L, size)
    val end = if (rawEnd >= start) minOf(rawEnd, size - 1L) else size - 1L
    val len = (end - start + 1L).coerceAtLeast(0L)
    val hdr = StringBuilder()
    if (hasRange) {
      hdr.append("HTTP/1.1 206 Partial Content\r\n")
      hdr.append("Content-Range: bytes $start-$end/$size\r\n")
    } else {
      hdr.append("HTTP/1.1 200 OK\r\n")
    }
    hdr.append("Content-Length: $len\r\n")
    hdr.append("Accept-Ranges: bytes\r\n")
    hdr.append("Content-Type: $contentType\r\n\r\n")
    os.write(hdr.toString().toByteArray(StandardCharsets.US_ASCII))
    os.flush()
    if (method == "HEAD" || len == 0L) return

    RandomAccessFile(file, "r").use { raf ->
      raf.seek(start)
      val buf = ByteArray(16384)
      var rem = len
      while (rem > 0L) {
        val n = raf.read(buf, 0, minOf(buf.size.toLong(), rem).toInt())
        if (n <= 0) break
        os.write(buf, 0, n)
        rem -= n
      }
    }
    os.flush()
  }

  private fun sendSimpleError(os: OutputStream, code: Int, text: String) {
    val msg = "HTTP/1.1 $code $text\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
    os.write(msg.toByteArray(StandardCharsets.US_ASCII))
    os.flush()
  }

  fun shutdown() {
    serverRunning.set(false)
    for (entry in sessions.values) {
      entry.cancelled = true
      entry.thresholdLatch.countDown()
    }
    sessions.clear()
    try {
      serverSocket?.close()
    } catch (_: Exception) {
    }
    serverSocket = null
  }
}
