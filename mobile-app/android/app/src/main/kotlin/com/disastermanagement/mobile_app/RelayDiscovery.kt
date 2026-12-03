package com.disastermanagement.mobile_app

import android.Manifest
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.content.pm.PackageManager
import android.net.wifi.p2p.WifiP2pManager
import android.net.wifi.p2p.WifiP2pConfig
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.util.UUID

/**
 * Foreground discovery for the enrolled-peer integration. Radio addresses are
 * ephemeral candidates and never serve as authenticated device identities.
 */
internal class RelayDiscovery(private val context: Context, private val channelAdapter: MethodChannel) {
    private fun receive(bytes: ByteArray, complete: (ByteArray?) -> Unit) {
        channelAdapter.invokeMethod("receiveFrame", bytes, object : MethodChannel.Result {
            override fun success(result: Any?) = complete((result as? ByteArray)?.takeIf { it.size in 1..RelayFrames.maxFrame })
            override fun error(code: String, message: String?, details: Any?) = complete(null)
            override fun notImplemented() = complete(null)
        })
    }
    private val main = Handler(Looper.getMainLooper())
    private val ble = context.getSystemService(BluetoothManager::class.java)
    private val wifi = context.getSystemService(WifiP2pManager::class.java)
    private val peers = linkedMapOf<String, Int>()
    private var wifiChannel: WifiP2pManager.Channel? = null
    private val wifiPeers = mutableSetOf<String>()
    private var wifiConnectionRequested = false
    private var scan: ScanCallback? = null
    private var scanFailed = false
    private var gatt: BluetoothGatt? = null
    private var gattReady = false
    private val service = ParcelUuid(UUID.fromString("58fed6b4-25c3-433c-b0ca-fe4465e1fc72"))
    private val blePayload = RelayBlePayload(context, ble, service, ::receive)
    private val wifiSockets = RelayWifiSockets(::receive)
    private val wifiPoll = object : Runnable {
        override fun run() {
            val channel = wifiChannel ?: return
            runCatching { wifi?.requestConnectionInfo(channel) { info ->
                if (wifiChannel === channel) {
                    if (info.groupFormed && info.isGroupOwner) info.groupOwnerAddress?.let(wifiSockets::serve)
                    else if (!info.groupFormed) wifiSockets.stop()
                }
            } }
            main.postDelayed(this, 1500)
        }
    }
    private val stopAfterWindow = Runnable { stopBle() }

    private fun allowed(permission: String) =
        context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    fun handle(call: MethodCall, result: MethodChannel.Result) {
        try {
            when (call.method) {
                "startBle" -> startBle(result)
                "bleFrame", "wifiFrame" -> {
                    val bytes = call.arguments as? ByteArray
                    if (bytes == null || bytes.size !in 1..RelayFrames.maxFrame) {
                        result.error("INVALID_FRAME", "Invalid relay frame.", null)
                        return
                    }
                    val done: (ByteArray?) -> Unit = { reply ->
                        if (reply == null) result.error("TRANSFER_FAILED", "Transfer interrupted or rejected. No peer receipt confirmed.", null)
                        else result.success(reply)
                    }
                    if (call.method == "bleFrame") {
                        val peer = gatt
                        if (!gattReady || peer == null) done(null) else blePayload.exchange(peer, bytes, done)
                    } else {
                        val group = wifiChannel
                        if (group == null || wifi == null) done(null)
                        else wifi.requestConnectionInfo(group) { info ->
                            val owner = info.groupOwnerAddress
                            if (wifiChannel !== group || !info.groupFormed || info.isGroupOwner || owner == null) done(null)
                            else wifiSockets.exchange(owner, bytes, done)
                        }
                    }
                }
                "bleCandidates" -> {
                    if (scanFailed) result.error("SCAN_FAILED", "Bluetooth LE discovery failed.", null)
                    else result.success(peers.map { mapOf("address" to it.key, "rssi" to it.value) })
                }
                "connectBle" -> connectBle(call.argument<String>("address"), result)
                "bleConnected" -> result.success(gattReady)
                "disconnectBle" -> {
                    closeGatt()
                    result.success(null)
                }
                "stopBle" -> {
                    stopBle()
                    blePayload.stopListener()
                    peers.clear()
                    scanFailed = false
                    result.success(null)
                }
                "startWifiDirect" -> startWifi(result)
                "wifiDirectCandidates" -> {
                    val channel = wifiChannel
                    if (channel == null || wifi == null) result.error("NOT_DISCOVERING", "Start Wi-Fi Direct discovery first.", null)
                    else wifi.requestPeers(channel) { list ->
                        if (wifiChannel !== channel) {
                            result.error("DISCOVERY_STOPPED", "Wi-Fi Direct discovery stopped.", null)
                        } else {
                            wifiPeers.clear()
                            wifiPeers.addAll(list.deviceList.take(100).map { it.deviceAddress })
                            result.success(wifiPeers.map { mapOf("address" to it) })
                        }
                    }
                }
                "connectWifiDirect" -> {
                    val channel = wifiChannel
                    val address = call.argument<String>("address")
                    if (channel == null || wifi == null || address == null || address !in wifiPeers) {
                        result.error("UNKNOWN_PEER", "Discover the Wi-Fi Direct peer first.", null)
                    } else {
                        @Suppress("DEPRECATION")
                        val config = WifiP2pConfig().apply { deviceAddress = address }
                        wifi.connect(channel, config, wifiAction(result) {
                            if (wifiChannel === channel) wifiConnectionRequested = true
                        })
                    }
                }
                "wifiCanExchange" -> {
                    val group = wifiChannel
                    if (group == null || wifi == null) result.success(false)
                    else wifi.requestConnectionInfo(group) { info ->
                        result.success(wifiChannel === group && info.groupFormed && !info.isGroupOwner)
                    }
                }
                "wifiDirectConnected" -> {
                    val channel = wifiChannel
                    if (channel == null || wifi == null) result.success(false)
                    else wifi.requestConnectionInfo(channel) { info ->
                        result.success(wifiChannel === channel && wifiConnectionRequested && info.groupFormed)
                    }
                }
                "stopWifiDirect" -> {
                    stopWifi()
                    result.success(null)
                }
                else -> result.notImplemented()
            }
        } catch (_: SecurityException) {
            result.error("PERMISSION_DENIED", "Nearby device permission is unavailable.", null)
        }
    }

    private fun startBle(result: MethodChannel.Result) {
        if (!context.packageManager.hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE)) {
            result.error("UNSUPPORTED", "Bluetooth LE is unavailable.", null)
            return
        }
        val permission = if (Build.VERSION.SDK_INT >= 31) Manifest.permission.BLUETOOTH_SCAN else Manifest.permission.ACCESS_FINE_LOCATION
        if (!allowed(permission) || (Build.VERSION.SDK_INT >= 31 && !allowed(Manifest.permission.BLUETOOTH_CONNECT))) {
            result.error("PERMISSION_DENIED", "Bluetooth discovery permission is unavailable.", null)
            return
        }
        if (Build.VERSION.SDK_INT >= 31 && !allowed(Manifest.permission.BLUETOOTH_ADVERTISE)) {
            result.error("PERMISSION_DENIED", "Bluetooth advertising permission is unavailable.", null)
            return
        }
        val scanner = ble?.adapter?.bluetoothLeScanner
        if (scanner == null) {
            result.error("RADIO_UNAVAILABLE", "Enable Bluetooth to discover peers.", null)
            return
        }
        stopBle()
        blePayload.startListener()
        peers.clear()
        scanFailed = false
        val callback = object : ScanCallback() {
            override fun onScanResult(callbackType: Int, result: ScanResult) {
                main.post {
                    if (scan === this && (peers.size < 100 || result.device.address in peers)) {
                        peers[result.device.address] = result.rssi
                    }
                }
            }

            override fun onScanFailed(errorCode: Int) {
                main.post {
                    if (scan === this) {
                        scanFailed = true
                        stopBle()
                    }
                }
            }
        }
        scan = callback
        scanner.startScan(listOf(ScanFilter.Builder().setServiceUuid(service).build()),
            ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_POWER).build(), callback)
        main.postDelayed(stopAfterWindow, 15_000)
        result.success(null)
    }

    private fun stopBle() {
        main.removeCallbacks(stopAfterWindow)
        val callback = scan ?: return
        scan = null
        runCatching { ble?.adapter?.bluetoothLeScanner?.stopScan(callback) }
    }

    private fun connectBle(address: String?, result: MethodChannel.Result) {
        if (address == null || address !in peers || ble?.adapter == null) {
            result.error("UNKNOWN_PEER", "Discover the Bluetooth LE peer first.", null)
            return
        }
        stopBle()
        closeGatt()
        blePayload.newLink()
        val callback = object : BluetoothGattCallback() {
            override fun onMtuChanged(link: BluetoothGatt, mtu: Int, status: Int) {
                main.post { if (link === gatt && status == BluetoothGatt.GATT_SUCCESS) blePayload.updatedMtu(mtu) }
            }

            override fun onCharacteristicWrite(link: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
                main.post { blePayload.written(link, status) }
            }

            override fun onCharacteristicRead(link: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
                if (Build.VERSION.SDK_INT >= 33) return
                val value = characteristic.value?.copyOf() ?: return
                main.post { blePayload.received(link, value, status) }
            }

            override fun onCharacteristicRead(link: BluetoothGatt, characteristic: BluetoothGattCharacteristic, value: ByteArray, status: Int) {
                val copy = value.copyOf()
                main.post { blePayload.received(link, copy, status) }
            }

            override fun onConnectionStateChange(link: BluetoothGatt, status: Int, newState: Int) {
                main.post {
                    if (link !== gatt) return@post
                    if (status != BluetoothGatt.GATT_SUCCESS || newState != BluetoothProfile.STATE_CONNECTED ||
                        !runCatching { link.discoverServices() }.getOrDefault(false)) closeGatt()
                }
            }

            override fun onServicesDiscovered(link: BluetoothGatt, status: Int) {
                main.post {
                    if (link !== gatt) return@post
                    if (status == BluetoothGatt.GATT_SUCCESS && link.getService(service.uuid) != null) {
                        runCatching { link.requestMtu(517) }
                        main.postDelayed({ if (link === gatt) gattReady = true }, 650)
                    } else closeGatt()
                }
            }
        }
        val link = ble.adapter.getRemoteDevice(address).connectGatt(context, false, callback)
        gatt = link
        main.postDelayed({ if (link === gatt && !gattReady) closeGatt() }, 15_000)
        result.success(null)
    }

    private fun closeGatt() {
        gattReady = false
        blePayload.finish()
        val link = gatt ?: return
        gatt = null
        runCatching { link.close() }
    }

    private fun startWifi(result: MethodChannel.Result) {
        if (wifi == null || !context.packageManager.hasSystemFeature(PackageManager.FEATURE_WIFI_DIRECT)) {
            result.error("UNSUPPORTED", "Wi-Fi Direct is unavailable.", null)
            return
        }
        val permission = if (Build.VERSION.SDK_INT >= 33) Manifest.permission.NEARBY_WIFI_DEVICES else Manifest.permission.ACCESS_FINE_LOCATION
        if (!allowed(permission)) {
            result.error("PERMISSION_DENIED", "Wi-Fi Direct discovery permission is unavailable.", null)
            return
        }
        val channel = wifiChannel ?: wifi.initialize(context, main.looper) { wifiChannel = null }
        if (channel == null) {
            result.error("RADIO_UNAVAILABLE", "Wi-Fi Direct is unavailable.", null)
            return
        }
        wifiChannel = channel
        main.removeCallbacks(wifiPoll)
        main.post(wifiPoll)
        wifi.discoverPeers(channel, wifiAction(result))
    }

    private fun wifiAction(result: MethodChannel.Result, accepted: () -> Unit = {}) = object : WifiP2pManager.ActionListener {
            override fun onSuccess() {
                accepted()
                result.success(null)
            }
            override fun onFailure(reason: Int) {
                result.error("WIFI_DIRECT_FAILED", "Wi-Fi Direct request failed.", null)
            }
    }

    private fun stopWifi() {
        main.removeCallbacks(wifiPoll)
        wifiSockets.stop()
        val channel = wifiChannel ?: return
        wifiChannel = null
        wifiPeers.clear()
        runCatching { wifi?.stopPeerDiscovery(channel, null) }
        wifiConnectionRequested = false
        runCatching { wifi?.cancelConnect(channel, null) }
        runCatching { wifi?.removeGroup(channel, null) }
        if (Build.VERSION.SDK_INT >= 27) channel.close()
    }

    fun dispose() {
        stop()
        wifiSockets.dispose()
    }

    fun stop() {
        stopBle()
        blePayload.stopListener()
        closeGatt()
        peers.clear()
        scanFailed = false
        stopWifi()
    }
}
