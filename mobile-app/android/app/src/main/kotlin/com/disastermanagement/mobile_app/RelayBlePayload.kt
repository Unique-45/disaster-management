package com.disastermanagement.mobile_app

import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattServer
import android.bluetooth.BluetoothGattServerCallback
import android.bluetooth.BluetoothGattService
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import android.os.SystemClock
import java.security.SecureRandom
import java.util.UUID

@Suppress("DEPRECATION")
internal class RelayBlePayload(
    private val context: Context,
    private val manager: BluetoothManager?,
    private val service: ParcelUuid,
    private val receive: (ByteArray, (ByteArray?) -> Unit) -> Unit
) {
    private val main = Handler(Looper.getMainLooper())
    private val random = SecureRandom()
    private val characteristicId = UUID.fromString("58fed6b5-25c3-433c-b0ca-fe4465e1fc72")
    private var server: BluetoothGattServer? = null
    private var advertising: AdvertiseCallback? = null
    private val peers = mutableMapOf<String, Peer>()
    private var mtu = 23
    private var client: Exchange? = null

    private class Peer {
        var mtu = 23
        var input = RelayFrames.Assembly()
        var receiving = false
        var reply: ArrayDeque<ByteArray>? = null
        var rejected = false
        var updated = SystemClock.elapsedRealtime()
        var started = updated
    }

    private class Exchange(
        val link: BluetoothGatt, val characteristic: BluetoothGattCharacteristic,
        val chunks: ArrayDeque<ByteArray>, val complete: (ByteArray?) -> Unit,
        val answer: RelayFrames.Assembly = RelayFrames.Assembly()
    )

    fun startListener() {
        if (server != null) return
        val advertiser = manager?.adapter?.bluetoothLeAdvertiser ?: return
        val callback = object : BluetoothGattServerCallback() {
            override fun onConnectionStateChange(device: BluetoothDevice, status: Int, newState: Int) {
                main.post {
                    if (newState == BluetoothProfile.STATE_CONNECTED) {
                        if (peers.size < 4) peers.putIfAbsent(device.address, Peer())
                        else runCatching { server?.cancelConnection(device) }
                    } else peers.remove(device.address)
                }
            }

            override fun onMtuChanged(device: BluetoothDevice, mtu: Int) {
                main.post { peers[device.address]?.mtu = mtu }
            }

            override fun onCharacteristicWriteRequest(device: BluetoothDevice, requestId: Int,
                characteristic: BluetoothGattCharacteristic, preparedWrite: Boolean,
                responseNeeded: Boolean, offset: Int, value: ByteArray) {
                val chunk = value.copyOf()
                main.post {
                    val local = server ?: return@post
                    val peer = peers[device.address]
                    var status = BluetoothGatt.GATT_FAILURE
                    if (peer != null && characteristic.uuid == characteristicId &&
                        !preparedWrite && responseNeeded && offset == 0 && !peer.receiving) {
                        val now = SystemClock.elapsedRealtime()
                        if (now - peer.updated > 25000 || now - peer.started > 90000 || peer.reply != null || peer.rejected) {
                            peer.input = RelayFrames.Assembly()
                            peer.started = now
                            peer.reply = null
                            peer.rejected = false
                        }
                        peer.updated = now
                        try {
                            val body = peer.input.add(chunk)
                            status = BluetoothGatt.GATT_SUCCESS
                            if (body != null) {
                                peer.receiving = true
                                peer.input = RelayFrames.Assembly()
                                receive(body) { response ->
                                    if (server !== local || peers[device.address] !== peer) return@receive
                                    peer.receiving = false
                                    if (response == null) peer.rejected = true
                                    else peer.reply = ArrayDeque(RelayFrames.chunks(random.nextInt(65536),
                                        response, (peer.mtu - 3).coerceIn(20, 512)))
                                }
                            }
                        } catch (_: IllegalArgumentException) {
                            peer.input = RelayFrames.Assembly()
                            peer.rejected = true
                        }
                    }
                    if (responseNeeded) runCatching { local.sendResponse(device, requestId, status, 0, null) }
                }
            }

            override fun onCharacteristicReadRequest(device: BluetoothDevice, requestId: Int, offset: Int,
                characteristic: BluetoothGattCharacteristic) {
                main.post {
                    val local = server ?: return@post
                    val peer = peers[device.address]
                    if (peer == null || offset != 0 || characteristic.uuid != characteristicId) {
                        runCatching { local.sendResponse(device, requestId, BluetoothGatt.GATT_FAILURE, 0, null) }
                        return@post
                    }
                    val data = if (peer.rejected) byteArrayOf(1) else peer.reply?.removeFirstOrNull() ?: byteArrayOf(0)
                    runCatching { local.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, 0, data) }
                }
            }

            override fun onServiceAdded(status: Int, added: BluetoothGattService) {
                main.post {
                    if (status != BluetoothGatt.GATT_SUCCESS || added.uuid != service.uuid || server == null) return@post
                    val advert = object : AdvertiseCallback() {
                        override fun onStartFailure(errorCode: Int) { main.post { stopListener() } }
                    }
                    advertising = advert
                    advertiser.startAdvertising(AdvertiseSettings.Builder()
                        .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_POWER)
                        .setConnectable(true).build(),
                        AdvertiseData.Builder().addServiceUuid(service).build(), advert)
                }
            }
        }
        val local = manager.openGattServer(context, callback) ?: return
        server = local
        val channel = BluetoothGattService(service.uuid, BluetoothGattService.SERVICE_TYPE_PRIMARY)
        channel.addCharacteristic(BluetoothGattCharacteristic(characteristicId,
            BluetoothGattCharacteristic.PROPERTY_READ or BluetoothGattCharacteristic.PROPERTY_WRITE,
            BluetoothGattCharacteristic.PERMISSION_READ or BluetoothGattCharacteristic.PERMISSION_WRITE))
        if (!local.addService(channel)) stopListener()
    }

    fun stopListener() {
        advertising?.let { callback -> runCatching { manager?.adapter?.bluetoothLeAdvertiser?.stopAdvertising(callback) } }
        advertising = null
        runCatching { server?.close() }
        server = null
        peers.clear()
    }

    fun newLink() { mtu = 23 }
    fun updatedMtu(value: Int) { if (value >= 23) mtu = value }

    fun exchange(link: BluetoothGatt, bytes: ByteArray, complete: (ByteArray?) -> Unit) {
        val characteristic = link.getService(service.uuid)?.getCharacteristic(characteristicId)
        if (client != null || characteristic == null) { complete(null); return }
        val current = Exchange(link, characteristic,
            ArrayDeque(RelayFrames.chunks(random.nextInt(65536), bytes, (mtu - 3).coerceIn(20, 512))), complete)
        client = current
        main.postDelayed({ if (client === current) finish(null) }, 90000)
        step(current)
    }

    private fun step(current: Exchange) {
        if (client !== current) return
        val next = current.chunks.removeFirstOrNull()
        if (next == null) { read(current); return }
        current.characteristic.writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
        current.characteristic.value = next
        if (!runCatching { current.link.writeCharacteristic(current.characteristic) }.getOrDefault(false)) finish(null)
    }

    private fun read(current: Exchange) {
        if (client === current && !runCatching { current.link.readCharacteristic(current.characteristic) }.getOrDefault(false)) finish(null)
    }

    fun written(link: BluetoothGatt, status: Int) {
        val current = client ?: return
        if (current.link !== link) return
        if (status != BluetoothGatt.GATT_SUCCESS) finish(null) else step(current)
    }

    fun received(link: BluetoothGatt, bytes: ByteArray, status: Int) {
        val current = client ?: return
        if (current.link !== link) return
        if (status != BluetoothGatt.GATT_SUCCESS || bytes.contentEquals(byteArrayOf(1))) { finish(null); return }
        if (bytes.contentEquals(byteArrayOf(0))) {
            main.postDelayed({ read(current) }, 120)
            return
        }
        try {
            val body = current.answer.add(bytes)
            if (body == null) read(current) else finish(body)
        } catch (_: IllegalArgumentException) { finish(null) }
    }

    fun finish(bytes: ByteArray? = null) {
        val current = client ?: return
        client = null
        current.complete(bytes)
    }
}
