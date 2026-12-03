package com.disastermanagement.mobile_app

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.FilterInputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketTimeoutException
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

internal class RelayWifiSockets(private val receive: (ByteArray, (ByteArray?) -> Unit) -> Unit) {
    private val main = Handler(Looper.getMainLooper())
    private val listener = Executors.newSingleThreadExecutor()
    private val client = Executors.newSingleThreadExecutor()
    private val lock = Any()
    private var server: ServerSocket? = null
    private var listeningAt: InetAddress? = null
    private var generation = 0
    private var outgoing: Socket? = null
    private var incoming: Socket? = null
    // Fixed service port; the interface address comes from Wi-Fi P2P group negotiation.
    private val port = 38649

    private fun readFrame(socket: Socket, window: Int): ByteArray {
        val deadline = SystemClock.elapsedRealtime() + window
        val input = object : FilterInputStream(socket.getInputStream()) {
            private fun updateTimeout() {
                val remaining = deadline - SystemClock.elapsedRealtime()
                if (remaining <= 0) throw SocketTimeoutException("Relay frame deadline exceeded")
                socket.soTimeout = remaining.toInt()
            }

            override fun read(): Int {
                updateTimeout()
                return super.read()
            }

            override fun read(bytes: ByteArray, offset: Int, length: Int): Int {
                updateTimeout()
                return super.read(bytes, offset, length)
            }
        }
        return RelayFrames.read(DataInputStream(input))
    }

    fun serve(address: InetAddress) {
        val ticket: Int
        synchronized(lock) {
            if (listeningAt == address) return
            stop()
            listeningAt = address
            ticket = generation
        }
        listener.execute {
            try {
                ServerSocket().use { local ->
                    local.reuseAddress = true
                    local.bind(InetSocketAddress(address, port), 1)
                    synchronized(lock) {
                        if (ticket != generation) return@execute
                        server = local
                    }
                    while (!local.isClosed) {
                        val socket = local.accept()
                        synchronized(lock) {
                            if (ticket != generation) {
                                socket.close()
                                return@execute
                            }
                            incoming = socket
                        }
                        val deadline = Runnable { runCatching { socket.close() }; Unit }
                        main.postDelayed(deadline, 25000)
                        try {
                            socket.use {
                                val message = readFrame(it, 10000)
                                val ready = CountDownLatch(1)
                                var answer: ByteArray? = null
                                main.post {
                                    if (synchronized(lock) { ticket != generation }) ready.countDown()
                                    else receive(message) { value -> answer = value; ready.countDown() }
                                }
                                if (ready.await(12, TimeUnit.SECONDS)) {
                                    answer?.let { response -> RelayFrames.write(DataOutputStream(it.getOutputStream()), response) }
                                }
                            }
                        } catch (_: Exception) {
                            // Failed/incomplete frames have no persistence acknowledgement.
                        } finally {
                            main.removeCallbacks(deadline)
                            synchronized(lock) { if (incoming === socket) incoming = null }
                        }
                    }
                }
            } catch (_: Exception) {
                // Discovery can try to start the listener again on the current group.
            } finally {
                synchronized(lock) {
                    if (ticket == generation) {
                        server = null
                        listeningAt = null
                    }
                }
            }
        }
    }

    fun exchange(address: InetAddress, bytes: ByteArray, complete: (ByteArray?) -> Unit) {
        val socket = Socket()
        synchronized(lock) {
            if (outgoing != null) { socket.close(); complete(null); return }
            outgoing = socket
        }
        val deadline = Runnable { runCatching { socket.close() }; Unit }
        main.postDelayed(deadline, 21000)
        client.execute {
            val response = runCatching {
                socket.use {
                    it.connect(InetSocketAddress(address, port), 4000)
                    RelayFrames.write(DataOutputStream(it.getOutputStream()), bytes)
                    readFrame(it, 15000)
                }
            }.getOrNull()
            main.removeCallbacks(deadline)
            synchronized(lock) { if (outgoing === socket) outgoing = null }
            main.post { complete(response) }
        }
    }

    fun stop() {
        synchronized(lock) {
            generation++
            listeningAt = null
            runCatching { server?.close() }
            runCatching { incoming?.close() }
            runCatching { outgoing?.close() }
            server = null
            incoming = null
            outgoing = null
        }
    }

    fun dispose() {
        stop()
        listener.shutdownNow()
        client.shutdownNow()
    }
}
