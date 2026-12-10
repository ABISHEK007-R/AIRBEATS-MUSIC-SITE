package com.airbeats.mobile

import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.nio.charset.StandardCharsets
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.zip.CRC32

/**
 * Lightweight local LAN HTTP chunk server (port 47834) allowing session peers behind on download
 * to pull verified audio byte ranges directly from peers or Host further ahead.
 * Enforces connected private-LAN peer IP check, session token verification, and CRC32 integrity.
 */
class AirBeatsChunkServer(
  private val port: Int = 47834,
  private val isPeerAllowed: (String) -> Boolean,
  private val getSessionId: () -> String,
  private val readChunkSlice: (cacheKey: String, offset: Long, len: Int) -> ChunkSlice?
) {
  data class ChunkSlice(
    val bytes: ByteArray,
    val totalExpectedBytes: Long,
    val availBytes: Long,
    val contentType: String
  )

  private val running = AtomicBoolean(false)
  private var serverSocket: ServerSocket? = null
  private val executor: ExecutorService = Executors.newCachedThreadPool()

  fun start() {
    if (running.get()) return
    running.set(true)
    executor.execute {
      var srv: ServerSocket? = null
      try {
        srv = ServerSocket().apply {
          reuseAddress = true
          bind(InetSocketAddress(port))
        }
        serverSocket = srv
        while (running.get() && !srv.isClosed) {
          val sock = try {
            srv.accept()
          } catch (_: Exception) {
            break
          } ?: break
          val ip = sock.inetAddress?.hostAddress.orEmpty()
          if (!running.get() || !isPeerAllowed(ip)) {
            try {
              sock.close()
            } catch (_: Exception) {
            }
            continue
          }
          executor.execute { handleChunkRequest(sock) }
        }
      } catch (_: Exception) {
      } finally {
        try {
          srv?.close()
        } catch (_: Exception) {
        }
      }
    }
  }

  private fun handleChunkRequest(socket: Socket) {
    try {
      socket.soTimeout = 3500
      val inp = socket.getInputStream()
      val rawReq = StringBuilder()
      var count = 0
      while (count < 4096) {
        val b = inp.read()
        if (b < 0) break
        rawReq.append(b.toChar())
        count += 1
        if (rawReq.endsWith("\r\n\r\n")) break
      }

      val lines = rawReq.toString().split("\r\n")
      val reqParts = lines.firstOrNull()?.split(" ") ?: return
      if (reqParts.size < 2 || !reqParts[0].equals("GET", ignoreCase = true)) {
        writeError(socket.getOutputStream(), 405, "Method Not Allowed")
        return
      }

      val activeSid = getSessionId()
      var reqSid = ""
      for (line in lines.drop(1)) {
        if (line.lowercase(Locale.US).startsWith("x-airbeats-session:")) {
          reqSid = line.substringAfter(":").trim()
        }
      }
      if (activeSid.isNotBlank() && reqSid != activeSid) {
        writeError(socket.getOutputStream(), 403, "Forbidden")
        return
      }

      val uri = reqParts[1]
      val path = uri.substringBefore("?")
      if (!path.startsWith("/chunk/")) {
        writeError(socket.getOutputStream(), 404, "Not Found")
        return
      }

      val rawKey = path.removePrefix("/chunk/")
      val query = uri.substringAfter("?", "")
      var offset = 0L
      var len = 131072
      for (pair in query.split("&")) {
        val k = pair.substringBefore("=")
        val v = pair.substringAfter("=", "")
        if (k == "start") offset = v.toLongOrNull()?.coerceAtLeast(0L) ?: 0L
        if (k == "len") len = v.toIntOrNull()?.coerceIn(1024, 262144) ?: 131072
      }

      val slice = readChunkSlice(rawKey, offset, len)
      if (slice == null || slice.bytes.isEmpty()) {
        writeError(socket.getOutputStream(), 404, "Chunk Unavailable")
        return
      }

      val crc = CRC32().apply { update(slice.bytes) }.value
      val os = socket.getOutputStream()
      val hdr = StringBuilder()
        .append("HTTP/1.1 200 OK\r\n")
        .append("Content-Length: ${slice.bytes.size}\r\n")
        .append("Content-Type: ${slice.contentType}\r\n")
        .append("X-Chunk-Crc32: $crc\r\n")
        .append("X-Track-Total-Bytes: ${slice.totalExpectedBytes}\r\n")
        .append("X-Peer-Avail-Bytes: ${slice.availBytes}\r\n")
        .append("Connection: close\r\n\r\n")
        .toString()
      os.write(hdr.toByteArray(StandardCharsets.US_ASCII))
      os.write(slice.bytes)
      os.flush()
    } catch (_: Exception) {
    } finally {
      try {
        socket.close()
      } catch (_: Exception) {
      }
    }
  }

  private fun writeError(os: OutputStream, code: Int, text: String) {
    val msg = "HTTP/1.1 $code $text\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
    os.write(msg.toByteArray(StandardCharsets.US_ASCII))
    os.flush()
  }

  fun stop() {
    running.set(false)
    try {
      serverSocket?.close()
    } catch (_: Exception) {
    }
    serverSocket = null
  }
}
