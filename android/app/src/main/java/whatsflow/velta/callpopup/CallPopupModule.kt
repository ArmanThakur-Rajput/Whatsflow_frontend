package whatsflow.velta.callpopup

import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class CallPopupModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
    override fun getName() = "CallPopup"

    @ReactMethod fun canDrawOverlays(p: Promise) = p.resolve(Settings.canDrawOverlays(ctx))

    @ReactMethod fun openOverlaySettings() {
        ctx.startActivity(
            Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${ctx.packageName}"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
    }

    @ReactMethod fun isIgnoringBatteryOptimizations(p: Promise) {
        val pm = ctx.getSystemService(android.content.Context.POWER_SERVICE) as PowerManager
        p.resolve(pm.isIgnoringBatteryOptimizations(ctx.packageName))
    }

    @ReactMethod fun requestIgnoreBatteryOptimizations() {
        try {
            ctx.startActivity(
                Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${ctx.packageName}"))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            )
        } catch (_: Exception) {
        }
    }

    @ReactMethod fun setEnabled(v: Boolean) = CallPopupState.setEnabled(ctx, v)
    @ReactMethod fun isEnabled(p: Promise) = p.resolve(CallPopupState.isEnabled(ctx))
    @ReactMethod fun getPopupNumber(p: Promise) = p.resolve(CallPopupState.number)

    /** really close everything: bubble + card (only the bubble's X / explicit close) */
    @ReactMethod fun closePopup() {
        CallPopupActivity.current?.get()?.closeOnly()
        BubbleService.send(ctx, BubbleService.ACTION_STOP)
    }

    /** card -> bubble */
    @ReactMethod fun minimize() {
        CallPopupActivity.current?.get()?.minimize()
    }

    /** true = big window (edit form), false = normal top card */
    @ReactMethod fun setExpanded(expanded: Boolean) {
        CallPopupActivity.current?.get()?.setExpanded(expanded)
    }

    /** what the native bubble shows (letter + ring colour like #EF4444) */
    @ReactMethod fun setBubbleInfo(label: String, color: String) {
        CallPopupState.label = label
        try { CallPopupState.color = android.graphics.Color.parseColor(color) } catch (_: Exception) {}
    }

    @ReactMethod fun openApp() {
        ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.let {
            ctx.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }

    @ReactMethod fun addListener(eventName: String) {}
    @ReactMethod fun removeListeners(count: Int) {}
}
