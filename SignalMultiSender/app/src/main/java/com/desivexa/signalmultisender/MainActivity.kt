package com.desivexa.signalmultisender

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.widget.*
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.NotificationCompat
import androidx.work.*
import java.util.concurrent.TimeUnit

class MainActivity : AppCompatActivity() {
    private lateinit var message: EditText
    private lateinit var interval: EditText
    private lateinit var status: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        createChannel()
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(32, 40, 32, 24)
        }
        layout.addView(TextView(this).apply { text = "Signal Multi Sender"; textSize = 24f })
        layout.addView(TextView(this).apply {
            text = "Background reminders for manually sharing messages. Signal does not provide an official API for automated group sending."
            textSize = 14f
        })
        message = EditText(this).apply { hint = "Type your message"; minLines = 3; gravity = 48 }
        layout.addView(message)
        interval = EditText(this).apply { hint = "Repeat interval in minutes (15 or more)"; inputType = 2 }
        layout.addView(interval)
        layout.addView(Button(this).apply {
            text = "Start schedule"
            setOnClickListener { startSchedule() }
        })
        layout.addView(Button(this).apply {
            text = "Stop schedule"
            setOnClickListener {
                WorkManager.getInstance(this@MainActivity).cancelUniqueWork("signal_share_reminder")
                status.text = "Schedule stopped"
            }
        })
        layout.addView(Button(this).apply {
            text = "Share message in Signal"
            setOnClickListener { shareToSignal() }
        })
        status = TextView(this).apply { text = "No active schedule"; textSize = 16f }
        layout.addView(status)
        setContentView(ScrollView(this).apply { addView(layout) })
    }

    private fun startSchedule() {
        val text = message.text.toString().trim()
        val minutes = interval.text.toString().toLongOrNull()
        if (text.isEmpty()) { message.error = "Enter a message"; return }
        if (minutes == null || minutes < 15) { interval.error = "Enter at least 15 minutes"; return }
        val request = PeriodicWorkRequestBuilder<ReminderWorker>(minutes, TimeUnit.MINUTES)
            .setInputData(workDataOf("message" to text))
            .build()
        WorkManager.getInstance(this).enqueueUniquePeriodicWork(
            "signal_share_reminder", ExistingPeriodicWorkPolicy.UPDATE, request
        )
        status.text = "Reminder scheduled every $minutes minutes. Sending still requires your action."
    }

    private fun shareToSignal() {
        val text = message.text.toString().trim()
        if (text.isEmpty()) { message.error = "Enter a message"; return }
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, text)
            setPackage("org.thoughtcrime.securesms")
        }
        try { startActivity(intent) }
        catch (_: Exception) {
            Toast.makeText(this, "Signal is not installed.", Toast.LENGTH_LONG).show()
        }
    }

    private fun createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(
                NotificationChannel("reminders", "Message reminders", NotificationManager.IMPORTANCE_DEFAULT)
            )
        }
    }
}

class ReminderWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        val msg = inputData.getString("message") ?: return Result.failure()
        val notification = NotificationCompat.Builder(applicationContext, "reminders")
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("Signal message reminder")
            .setContentText("Your scheduled message is ready to share.")
            .setStyle(NotificationCompat.BigTextStyle().bigText(msg))
            .setAutoCancel(true)
            .build()
        val manager = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify(1001, notification)
        return Result.success()
    }
}
