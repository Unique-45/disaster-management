package com.disastermanagement.mobile_app

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.File
import java.io.FileNotFoundException
import java.security.GeneralSecurityException
import java.security.KeyStore
import java.security.MessageDigest
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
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

    private fun keyStore() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

    private fun readCredential(file: AtomicFile, alias: String): String? {
        val encrypted = try {
            file.readFully()
        } catch (_: FileNotFoundException) {
            return null
        }
        val ks = keyStore()
        val key = ks.getKey(alias, null) as? SecretKey ?: return null
        val ivLength = 12
        if (encrypted.size <= ivLength) {
            file.delete()
            return null
        }
        return try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, encrypted, 0, ivLength))
            cipher.doFinal(encrypted, ivLength, encrypted.size - ivLength).toString(Charsets.UTF_8)
        } catch (_: KeyPermanentlyInvalidatedException) {
            ks.deleteEntry(alias)
            file.delete()
            null
        } catch (_: GeneralSecurityException) {
            ks.deleteEntry(alias)
            file.delete()
            null
        }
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
