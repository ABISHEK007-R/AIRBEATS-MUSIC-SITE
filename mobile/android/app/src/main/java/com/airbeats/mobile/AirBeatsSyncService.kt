package com.airbeats.mobile

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat

/**
 * Android Foreground Service + Partial WakeLock that keeps Host/Listener hotspot sockets,
 * UDP clock-sync beacons, and background 70% track caching alive when the app is minimized.
 */
class AirBeatsSyncService : Service() {
  private var wakeLock: PowerManager.WakeLock? = null

  companion object {
    private const val CHANNEL_ID = "airbeats_sync_session"
    private const val NOTIFICATION_ID = 47831
    private const val EXTRA_TITLE = "sync_title"
    private const val EXTRA_BODY = "sync_body"

    fun startOrUpdate(context: Context, title: String, body: String) {
      val intent = Intent(context, AirBeatsSyncService::class.java).apply {
        putExtra(EXTRA_TITLE, title)
        putExtra(EXTRA_BODY, body)
      }
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          context.startForegroundService(intent)
        } else {
          context.startService(intent)
        }
      } catch (_: Exception) {
      }
    }

    fun stop(context: Context) {
      try {
        context.stopService(Intent(context, AirBeatsSyncService::class.java))
      } catch (_: Exception) {
      }
    }
  }

  override fun onCreate() {
    super.onCreate()
    ensureChannel()
    acquireWakeLock()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val title = intent?.getStringExtra(EXTRA_TITLE) ?: "AirBeats Group Sync Active"
    val body = intent?.getStringExtra(EXTRA_BODY) ?: "Keeping Hotspot Wi-Fi playback aligned in background."
    val notification = buildNotification(title, body)
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(
          NOTIFICATION_ID,
          notification,
          ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
        )
      } else {
        startForeground(NOTIFICATION_ID, notification)
      }
    } catch (_: Exception) {
    }
    return START_NOT_STICKY
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    try {
      AirBeatsNativeModule.handleAppTaskRemoved()
    } catch (_: Exception) {
    }
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        stopForeground(STOP_FOREGROUND_REMOVE)
      } else {
        @Suppress("DEPRECATION")
        stopForeground(true)
      }
      stopSelf()
    } catch (_: Exception) {
    }
    super.onTaskRemoved(rootIntent)
  }

  private fun ensureChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      val existing = nm.getNotificationChannel(CHANNEL_ID)
      if (existing == null) {
        val channel = NotificationChannel(
          CHANNEL_ID,
          "AirBeats Sync Session",
          NotificationManager.IMPORTANCE_LOW
        ).apply {
          description = "Maintains synchronized multi-device playback while AirBeats is minimized."
          setShowBadge(false)
        }
        nm.createNotificationChannel(channel)
      }
    }
  }

  private fun buildNotification(title: String, body: String): Notification {
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
    val piFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    } else {
      PendingIntent.FLAG_UPDATE_CURRENT
    }
    val pendingIntent = if (launchIntent != null) {
      PendingIntent.getActivity(this, 0, launchIntent, piFlags)
    } else null

    val builder = NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle(title)
      .setContentText(body)
      .setSmallIcon(applicationInfo.icon)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)

    if (pendingIntent != null) {
      builder.setContentIntent(pendingIntent)
    }
    return builder.build()
  }

  private fun acquireWakeLock() {
    try {
      if (wakeLock?.isHeld == true) return
      val pm = applicationContext.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
      wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AirBeats:SyncSessionWakeLock")?.apply {
        setReferenceCounted(false)
        acquire(6 * 60 * 60 * 1000L) // Up to 6h session safety bound
      }
    } catch (_: Exception) {
    }
  }

  override fun onDestroy() {
    try {
      if (wakeLock?.isHeld == true) {
        wakeLock?.release()
      }
    } catch (_: Exception) {
    }
    wakeLock = null
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null
}
