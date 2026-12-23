package whatsflow.velta.callpopup

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.telephony.TelephonyManager

class CallReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != TelephonyManager.ACTION_PHONE_STATE_CHANGED) return
        when (intent.getStringExtra(TelephonyManager.EXTRA_STATE)) {
            TelephonyManager.EXTRA_STATE_RINGING -> {
                if (!CallPopupState.isEnabled(context) || !Settings.canDrawOverlays(context)) return
                @Suppress("DEPRECATION")
                val number = intent.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER)
                if (number.isNullOrBlank()) return            // 1st broadcast has no number
                if (CallPopupState.lastRingNumber == number) return
                CallPopupState.lastRingNumber = number
                CallPopupState.number = number
                // start the foreground service (keeps process alive) and hide any old bubble
                BubbleService.send(context, BubbleService.ACTION_HIDE)
                context.startActivity(
                    Intent(context, CallPopupActivity::class.java).addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK or
                            Intent.FLAG_ACTIVITY_NO_ANIMATION
                    )
                )
            }
            // call accepted -> card becomes the bubble
            TelephonyManager.EXTRA_STATE_OFFHOOK ->
                CallPopupActivity.current?.get()?.minimize()
            // call rejected / ended / missed -> card becomes the bubble (never auto-closes)
            TelephonyManager.EXTRA_STATE_IDLE -> {
                CallPopupState.lastRingNumber = null
                CallPopupActivity.current?.get()?.minimize()
            }
        }
    }
}
