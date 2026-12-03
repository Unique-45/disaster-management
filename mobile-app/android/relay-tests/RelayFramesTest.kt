package com.disastermanagement.mobile_app

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream

fun main() {
    val payload = ByteArray(32768) { (it % 257).toByte() }
    for (packet in listOf(20, 180, 512)) {
        val chunks = RelayFrames.chunks(173, payload, packet)
        val receiver = RelayFrames.Assembly()
        chunks.dropLast(1).forEach { check(receiver.add(it) == null) }
        check(receiver.add(chunks.last())!!.contentEquals(payload))
        check(runCatching { RelayFrames.Assembly().add(chunks[1]) }.isFailure)
        val interrupted = RelayFrames.Assembly()
        interrupted.add(chunks[0])
        check(runCatching { interrupted.add(chunks[0]) }.isFailure)
        val corrupt = RelayFrames.Assembly()
        chunks.dropLast(1).forEach { corrupt.add(it) }
        val last = chunks.last().copyOf().also { it[it.lastIndex] = (it.last().toInt() xor 1).toByte() }
        check(runCatching { corrupt.add(last) }.isFailure)
    }
    val wire = ByteArrayOutputStream()
    RelayFrames.write(DataOutputStream(wire), payload)
    val bytes = wire.toByteArray()
    check(RelayFrames.read(DataInputStream(ByteArrayInputStream(bytes))).contentEquals(payload))
    check(runCatching {
        RelayFrames.read(DataInputStream(ByteArrayInputStream(bytes.copyOf(bytes.size - 1))))
    }.isFailure)
    val invalid = bytes.copyOf().also { it[it.lastIndex] = (it.last().toInt() xor 1).toByte() }
    check(runCatching { RelayFrames.read(DataInputStream(ByteArrayInputStream(invalid))) }.isFailure)
    println("RelayFrames checks passed (three GATT sizes, ordering, interruption, integrity, TCP framing)")
}
