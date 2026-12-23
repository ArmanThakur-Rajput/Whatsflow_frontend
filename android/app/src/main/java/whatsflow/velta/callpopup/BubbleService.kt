package whatsflow.velta.callpopup

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import kotlin.math.abs

/**
 * Foreground service that owns the floating bubble (a small TYPE_APPLICATION_OVERLAY window).
 * Only the bubble's own pixels take touches, so the rest of the phone works normally.
 * It stays on top of every app until the user presses its X.
 */
class BubbleService : Service() {
    companion object {
        const val ACTION_SHOW = "callpopup.SHOW_BUBBLE"
        const val ACTION_HIDE = "callpopup.HIDE_BUBBLE"
        const val ACTION_STOP = "callpopup.STOP"
        private const val CHANNEL = "call_popup_bubble"
        private const val NOTIF_ID = 7421

        fun send(ctx: Context, action: String) {
            val i = Intent(ctx, BubbleService::class.java).setAction(action)
            try {
                if (action == ACTION_STOP) ctx.startService(i)
                else ContextCompat.startForegroundService(ctx, i)
            } catch (_: Exception) {
            }
        }
    }

    private var wm: WindowManager? = null
    private var bubble: View? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        wm = getSystemService(WINDOW_SERVICE) as WindowManager
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            hideBubble()
            CallPopupActivity.current?.get()?.closeOnly()
            stopForeground(true)
            stopSelf()
            return START_NOT_STICKY
        }
        startFg()
        when (intent?.action) {
            ACTION_SHOW -> showBubble()
            ACTION_HIDE -> hideBubble()
        }
        return START_NOT_STICKY
    }

    private fun startFg() {
        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(
                NotificationChannel(CHANNEL, "Call popup", NotificationManager.IMPORTANCE_MIN)
            )
        }
        val stop = PendingIntent.getService(
            this, 1,
            Intent(this, BubbleService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val n: Notification = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.sym_action_call)
            .setContentTitle("Call popup is active")
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .setOngoing(true)
            .addAction(0, "Close", stop)
            .build()
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIF_ID, n, 0x40000000) // FOREGROUND_SERVICE_TYPE_SPECIAL_USE
        } else {
            startForeground(NOTIF_ID, n)
        }
    }

    private fun showBubble() {
        if (bubble != null || !Settings.canDrawOverlays(this)) return
        val d = resources.displayMetrics.density
        val circleSize = (60 * d).toInt()
        val badgeSize = (24 * d).toInt()
        val rootSize = (72 * d).toInt()

        val root = FrameLayout(this)

        val circle = TextView(this).apply {
            text = CallPopupState.label
            gravity = Gravity.CENTER
            textSize = 22f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(CallPopupState.color)
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.WHITE)
                setStroke((3 * d).toInt(), CallPopupState.color)
            }
            elevation = 8 * d
        }
        root.addView(
            circle,
            FrameLayout.LayoutParams(circleSize, circleSize, Gravity.BOTTOM or Gravity.START)
        )

        val badge = TextView(this).apply {
            text = "✕"
            gravity = Gravity.CENTER
            textSize = 11f
            setTextColor(Color.WHITE)
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(0xFFEF4444.toInt())
                setStroke((2 * d).toInt(), Color.WHITE)
            }
            elevation = 10 * d
            setOnClickListener { send(this@BubbleService, ACTION_STOP) }
        }
        root.addView(
            badge,
            FrameLayout.LayoutParams(badgeSize, badgeSize, Gravity.TOP or Gravity.END)
        )

        val type = if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE
        val lp = WindowManager.LayoutParams(
            rootSize, rootSize, type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        )
        lp.gravity = Gravity.TOP or Gravity.START
        val screenW = resources.displayMetrics.widthPixels
        lp.x = if (CallPopupState.bubbleX >= 0) CallPopupState.bubbleX else screenW - rootSize - (8 * d).toInt()
        lp.y = if (CallPopupState.bubbleY >= 0) CallPopupState.bubbleY else (120 * d).toInt()

        var downX = 0f; var downY = 0f; var startX = 0; var startY = 0; var moved = false
        circle.setOnTouchListener { _, e ->
            when (e.action) {
                MotionEvent.ACTION_DOWN -> {
                    downX = e.rawX; downY = e.rawY; startX = lp.x; startY = lp.y; moved = false; true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = e.rawX - downX
                    val dy = e.rawY - downY
                    if (abs(dx) > 8 * d || abs(dy) > 8 * d) moved = true
                    if (moved) {
                        lp.x = startX + dx.toInt()
                        lp.y = startY + dy.toInt()
                        try { wm?.updateViewLayout(root, lp) } catch (_: Exception) {}
                    }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (moved) {
                        CallPopupState.bubbleX = lp.x
                        CallPopupState.bubbleY = lp.y
                    } else {
                        openCard()
                    }
                    true
                }
                else -> false
            }
        }

        try {
            wm?.addView(root, lp)
            bubble = root
        } catch (_: Exception) {
        }
    }

    private fun openCard() {
        hideBubble()
        startActivity(
            Intent(this, CallPopupActivity::class.java).addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK or
                    Intent.FLAG_ACTIVITY_NO_ANIMATION
            )
        )
    }

    private fun hideBubble() {
        bubble?.let { try { wm?.removeView(it) } catch (_: Exception) {} }
        bubble = null
    }

    override fun onDestroy() {
        hideBubble()
        super.onDestroy()
    }
}
