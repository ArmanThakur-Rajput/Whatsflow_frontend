package __PACKAGE__.callpopup

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** JS bridge: permission helpers, on/off switch and popup control. */
class CallPopupModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {

    override fun getName(): String = "CallPopup"

    private fun startSettings(intent: Intent) {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        ctx.startActivity(intent)
    }

    @ReactMethod
    fun canDrawOverlays(promise: Promise) {
        promise.resolve(Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(ctx))
    }

    @ReactMethod
    fun openOverlaySettings() {
        val intent = Intent(
            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:" + ctx.packageName)
        )
        startSettings(intent)
    }

    @ReactMethod
    fun isIgnoringBatteryOptimizations(promise: Promise) {
        val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
        promise.resolve(Build.VERSION.SDK_INT < 23 || pm.isIgnoringBatteryOptimizations(ctx.packageName))
    }

    @ReactMethod
    fun requestIgnoreBatteryOptimizations() {
        try {
            startSettings(
                Intent(
                    Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                    Uri.parse("package:" + ctx.packageName)
                )
            )
        } catch (e: Exception) {
            startSettings(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
        }
    }

    @ReactMethod
    fun setEnabled(enabled: Boolean) {
        ctx.getSharedPreferences(CallPopupConfig.PREFS, Context.MODE_PRIVATE)
            .edit().putBoolean(CallPopupConfig.KEY_ENABLED, enabled).apply()
    }

    @ReactMethod
    fun isEnabled(promise: Promise) {
        promise.resolve(
            ctx.getSharedPreferences(CallPopupConfig.PREFS, Context.MODE_PRIVATE)
                .getBoolean(CallPopupConfig.KEY_ENABLED, false)
        )
    }

    /** Number of the call the popup was opened for. */
    @ReactMethod
    fun getPopupNumber(promise: Promise) {
        promise.resolve(CallPopupConfig.currentNumber)
    }

    @ReactMethod
    fun closePopup() {
        val a = CallPopupActivity.current ?: return
        a.runOnUiThread { a.finishAndRemoveTask() }
    }

    /** Opens the main app and closes the popup. */
    @ReactMethod
    fun openApp() {
        val launch = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)
        if (launch != null) {
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
            ctx.startActivity(launch)
        }
        closePopup()
    }

    @ReactMethod
    fun addListener(eventName: String) { /* required by NativeEventEmitter, unused */ }

    @ReactMethod
    fun removeListeners(count: Int) { /* required by NativeEventEmitter, unused */ }
}
