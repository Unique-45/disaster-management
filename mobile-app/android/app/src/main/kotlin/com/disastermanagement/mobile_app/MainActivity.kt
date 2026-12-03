package com.disastermanagement.mobile_app

import android.Manifest
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import java.io.File
import java.io.FileNotFoundException
import java.security.KeyStore
import java.security.MessageDigest
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class MainActivity : FlutterActivity() {
    private var relayDiscovery: RelayDiscovery? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        val relayChannel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "resq/relay_discovery")
        val discovery = RelayDiscovery(applicationContext, relayChannel)
        relayDiscovery = discovery
        relayChannel.setMethodCallHandler { call, result ->
            if (call.method == "permissions") {
                val permissions = when (call.argument<String>("radio")) {
                    "wifi" -> if (Build.VERSION.SDK_INT >= 33) arrayOf(Manifest.permission.NEARBY_WIFI_DEVICES)
                        else arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
                    else -> if (Build.VERSION.SDK_INT >= 31) arrayOf(Manifest.permission.BLUETOOTH_SCAN,
                        Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_ADVERTISE)
                        else arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
                }
                val missing = permissions.filter { checkSelfPermission(it) != android.content.pm.PackageManager.PERMISSION_GRANTED }
                if (missing.isNotEmpty()) requestPermissions(missing.toTypedArray(), 711)
                result.success(missing.isEmpty())
            } else discovery.handle(call, result)
        }
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "resq/android_push")
            .setMethodCallHandler { call, result ->
                val configured = FirebaseApp.getApps(this).isNotEmpty()
                when (call.method) {
                    "configure" -> {
                        if (configured && !AndroidPushState.notificationsAllowed(this) && Build.VERSION.SDK_INT >= 33) {
                            val prefs = getSharedPreferences("resq_android_push", MODE_PRIVATE)
                            if (!prefs.getBoolean("permissionRequested", false)) {
                                prefs.edit().putBoolean("permissionRequested", true).apply()
                                requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 710)
                            }
                        }
                        result.success(configured)
                    }
                    "allowed" -> result.success(configured && AndroidPushState.notificationsAllowed(this))
                    "token" -> {
                        if (!configured || !AndroidPushState.notificationsAllowed(this)) result.success(null)
                        else FirebaseMessaging.getInstance().token.addOnCompleteListener {
                            result.success(if (it.isSuccessful) it.result else null)
                        }
                    }
                    "device" -> result.success(AndroidPushState.deviceId(this))
                    "currentBinding" -> result.success(AndroidPushState.binding(this))
                    "binding" -> {
                        AndroidPushState.setBinding(this, call.argument<String>("id"))
                        result.success(null)
                    }
                    "receipts" -> result.success(AndroidPushState.receipts(this))
                    "removeReceipt" -> {
                        call.argument<String>("value")?.let { AndroidPushState.removeReceipt(this, it) }
                        result.success(null)
                    }
                    "tapped" -> result.success(AndroidPushState.tapped(this, intent))
                    "logout" -> {
                        AndroidPushState.setBinding(this, null)
                        if (!configured) result.success(null)
                        else FirebaseMessaging.getInstance().deleteToken().addOnCompleteListener { result.success(null) }
                    }
                    else -> result.notImplemented()
                }
            }
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "resq/citizen_credentials")
            .setMethodCallHandler { call, result ->
                try {
                    val origin = requireNotNull(call.argument<String>("origin"))
                    require(origin.length in 1..512)
                    val suffix = MessageDigest.getInstance("SHA-256").digest(origin.toByteArray())
                        .joinToString("") { "%02x".format(it) }
                    val alias = "resq_citizen_$suffix"
                    val file = AtomicFile(File(noBackupFilesDir, alias))
                    when (call.method) {
                        "read" -> result.success(readCredential(file, alias))
                        "write" -> {
                            val value = requireNotNull(call.argument<String>("value"))
                            require(if (origin.endsWith("/offline-owner")) Regex("[a-f0-9-]{36}/[a-f0-9]{64}").matches(value) else value.length == 43)
                            writeCredential(file, alias, value)
                            result.success(null)
                        }
                        "delete" -> {
                            keyStore().deleteEntry(alias)
                            file.delete()
                            result.success(null)
                        }
                        else -> result.notImplemented()
                    }
                } catch (_: Exception) {
                    result.error("CREDENTIAL_STORAGE_UNAVAILABLE", "Secure credential storage failed.", null)
                }
            }
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
    }

    override fun onDestroy() {
        relayDiscovery?.dispose()
        relayDiscovery = null
        super.onDestroy()
    }

    override fun onStop() {
        relayDiscovery?.stop()
        super.onStop()
    }

    private fun keyStore() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

    private fun readCredential(file: AtomicFile, alias: String): String? {
        val encrypted = try {
            file.readFully()
        } catch (_: FileNotFoundException) {
            return null
        }
        val key = keyStore().getKey(alias, null) as? SecretKey ?: return null
        val ivLength = 12
        require(encrypted.size > ivLength)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, encrypted, 0, ivLength))
        return cipher.doFinal(encrypted, ivLength, encrypted.size - ivLength).toString(Charsets.UTF_8)
    }

    private fun writeCredential(file: AtomicFile, alias: String, value: String) {
        val key = keyStore().getKey(alias, null) as? SecretKey ?: KeyGenerator
            .getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
            .apply {
                init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .build())
            }
            .generateKey()
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key)
        require(cipher.iv.size == 12)
        val encrypted = cipher.iv + cipher.doFinal(value.toByteArray(Charsets.UTF_8))
        val output = file.startWrite()
        try {
            output.write(encrypted)
            file.finishWrite(output)
        } catch (error: Exception) {
            file.failWrite(output)
            throw error
        }
    }
}
