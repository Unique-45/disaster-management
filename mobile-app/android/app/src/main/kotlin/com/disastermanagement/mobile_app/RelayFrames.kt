package com.disastermanagement.mobile_app

import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.nio.ByteBuffer
import java.security.MessageDigest

internal object RelayFrames {
    const val maxFrame = 32768
    const val header = 8
    private const val magic: Short = 0x5251
    private const val hashLength = 32
    private fun hash(data: ByteArray) = MessageDigest.getInstance("SHA-256").digest(data)

    fun chunks(id: Int, body: ByteArray, packet: Int): List<ByteArray> {
        require(body.size in 1..maxFrame && id in 0..65535 && packet in 20..512)
        val payload = body + hash(body)
        val size = packet - header
        val total = (payload.size + size - 1) / size
        return (0 until total).map { index ->
            val part = payload.copyOfRange(index * size, minOf(payload.size, (index + 1) * size))
            ByteBuffer.allocate(header + part.size).putShort(magic).putShort(id.toShort())
                .putShort(index.toShort()).putShort(total.toShort()).put(part).array()
        }
    }

    class Assembly {
        private val bytes = ByteArrayOutputStream()
        private var id = -1
        private var expected = -1
        private var next = 0

        fun add(chunk: ByteArray): ByteArray? {
            require(chunk.size in header + 1..512)
            val buffer = ByteBuffer.wrap(chunk)
            require(buffer.short == magic)
            val frameId = buffer.short.toInt() and 65535
            val index = buffer.short.toInt() and 65535
            val count = buffer.short.toInt() and 65535
            require(count in 1..((maxFrame + hashLength + 11) / 12))
            if (next == 0) {
                id = frameId
                expected = count
            }
            require(frameId == id && count == expected && index == next && index < count)
            require(bytes.size() + buffer.remaining() <= maxFrame + hashLength)
            bytes.write(chunk, header, chunk.size - header)
            next++
            if (next != expected) return null
            val packed = bytes.toByteArray()
            require(packed.size > hashLength)
            val body = packed.copyOfRange(0, packed.size - hashLength)
            require(MessageDigest.isEqual(hash(body), packed.copyOfRange(packed.size - hashLength, packed.size)))
            return body
        }
    }

    fun write(socket: DataOutputStream, body: ByteArray) {
        require(body.size in 1..maxFrame)
        socket.writeInt(body.size)
        socket.write(body)
        socket.write(hash(body))
        socket.flush()
    }

    fun read(socket: DataInputStream): ByteArray {
        val length = socket.readInt()
        require(length in 1..maxFrame)
        val body = ByteArray(length).also(socket::readFully)
        val expected = ByteArray(hashLength).also(socket::readFully)
        require(MessageDigest.isEqual(hash(body), expected))
        return body
    }
}
