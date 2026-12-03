package com.disastermanagement.mobile_app

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import java.util.UUID

private const val CHANNEL = "resq_emergency_inbox"
private const val OPEN_INBOX = "com.disastermanagement.mobile_app.OPEN_PUSH_INBOX"
private const val NOTIFICATION = 1

internal object AndroidPushState {
    private fun prefs(context: Context) = context.getSharedPreferences("resq_android_push", Context.MODE_PRIVATE)

    @Synchronized
    fun deviceId(context: Context): String {
        val prefs = prefs(context)
        return prefs.getString("device", null) ?: UUID.randomUUID().toString().also {
            prefs.edit().putString("device", it).commit()
        }
    }

    fun notificationsAllowed(context: Context): Boolean {
        val manager = context.getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(NotificationChannel(CHANNEL, "Emergency inbox", NotificationManager.IMPORTANCE_HIGH))
        }
        return (Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) &&
            manager.areNotificationsEnabled() &&
            (Build.VERSION.SDK_INT < 26 || manager.getNotificationChannel(CHANNEL).importance != NotificationManager.IMPORTANCE_NONE)
    }

    @Synchronized
    fun setBinding(context: Context, binding: String?) {
        val prefs = prefs(context)
        if (binding == prefs.getString("binding", null)) return
        prefs.edit().putString("binding", binding).remove("receipts").remove("seen").commit()
        context.getSystemService(NotificationManager::class.java).cancel(NOTIFICATION)
    }

    @Synchronized
    fun binding(context: Context): String? = prefs(context).getString("binding", null)

    @Synchronized
    fun receipts(context: Context): List<String> = prefs(context).getStringSet("receipts", emptySet())!!.toList()

    @Synchronized
    fun removeReceipt(context: Context, receipt: String) {
        val prefs = prefs(context)
        prefs.edit().putStringSet("receipts", receipts(context).toSet() - receipt).commit()
    }

    fun tapped(context: Context, intent: Intent): Map<String, String>? {
        if (intent.action != OPEN_INBOX) return null
        intent.action = null
        val expectedBinding = intent.getStringExtra("binding") ?: return null
        val expiry = intent.getLongExtra("expiry", 0)
        if (expectedBinding != binding(context) || expiry <= System.currentTimeMillis() / 1000) return null
        return intent.getStringExtra("notice")?.let { mapOf("noticeId" to it) } ?: emptyMap()
    }

    @Synchronized
    fun receive(context: Context, data: Map<String, String>) {
        if (data["type"] != "INBOX_CHANGED") return
        val binding = data["bindingId"] ?: return
        val notice = data["noticeId"] ?: return
        val attempt = data["attemptId"] ?: return
        val expiry = data["expiresAt"]?.toLongOrNull() ?: return
        val now = System.currentTimeMillis() / 1000
        if (expiry <= now || expiry > now + 86400 || listOf(binding, notice, attempt).any {
                runCatching { UUID.fromString(it).toString() }.getOrNull() != it
            }) return
        val prefs = prefs(context)
        if (binding != prefs.getString("binding", null)) return
        val seen = prefs.getStringSet("seen", emptySet())!!.filter { (it.substringAfter('/').toLongOrNull() ?: 0) > now }
        if (seen.any { it.startsWith("$attempt/") }) return
        val receipt = "$binding/$notice/$attempt/$expiry"
        val pending = (receipts(context).filter { (it.substringAfterLast('/').toLongOrNull() ?: 0) > now } + receipt).takeLast(100)
        prefs.edit().putStringSet("seen", (seen + "$attempt/$expiry").takeLast(100).toSet())
            .putStringSet("receipts", pending.toSet()).commit()

        if (!notificationsAllowed(context)) return
        val intent = Intent(context, MainActivity::class.java).setAction(OPEN_INBOX)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("binding", binding).putExtra("expiry", expiry)
        if (data["destination"] == "NEARBY_SOS") intent.putExtra("notice", notice)
        val click = PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        @Suppress("DEPRECATION")
        val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, CHANNEL) else Notification.Builder(context)
        if (Build.VERSION.SDK_INT >= 26) builder.setTimeoutAfter((expiry - now) * 1000)
        val notification = builder.setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle("ResQ-Safe 360")
            .setContentText("Open the app to check your emergency inbox.")
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentIntent(click).setAutoCancel(true).build()
        context.getSystemService(NotificationManager::class.java).notify(NOTIFICATION, notification)
    }
}

class AndroidPushService : FirebaseMessagingService() {
    override fun onMessageReceived(message: RemoteMessage) {
        AndroidPushState.receive(this, message.data)
    }
}
