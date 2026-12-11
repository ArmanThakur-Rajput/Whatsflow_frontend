package __PACKAGE__.callpopup

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import android.telephony.TelephonyManager
import android.util.Log

/**
 * Declared in the manifest, so Android wakes the app process for every call
 * state change even when the app is closed. Only INCOMING calls matter here.
 */
class PhoneStateReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != TelephonyManager.ACTION_PHONE_STATE_CHANGED) return

        val state = intent.getStringExtra(TelephonyManager.EXTRA_STATE) ?: return
        if (state != TelephonyManager.EXTRA_STATE_RINGING) return

        val prefs = context.getSharedPreferences(CallPopupConfig.PREFS, Context.MODE_PRIVATE)
        if (!prefs.getBoolean(CallPopupConfig.KEY_ENABLED, false)) return

        // Android sends RINGING twice: first without the number, then with it.
        @Suppress("DEPRECATION")
        val number = intent.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER)
        if (number.isNullOrBlank()) return

        if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(context)) {
            Log.w(TAG, "Display-over-other-apps permission missing, popup skipped")
            return
        }

        val now = System.currentTimeMillis()
        synchronized(CallPopupConfig) {
            if (number == CallPopupConfig.lastNumber && now - CallPopupConfig.lastAt < 3000L) return
            CallPopupConfig.lastNumber = number
            CallPopupConfig.lastAt = now
        }

        try {
            CallPopupActivity.show(context.applicationContext, number)
        } catch (e: Exception) {
            Log.e(TAG, "Could not show call popup", e)
        }
    }

    companion object {
        private const val TAG = "CallPopup"
    }
}
