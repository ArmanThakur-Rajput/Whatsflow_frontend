package __PACKAGE__.callpopup

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate
import expo.modules.ReactActivityDelegateWrapper
import __APP_PACKAGE__.BuildConfig

/**
 * Transparent activity that renders the "CallPopup" React component (registered in
 * index.ts) on top of the dialer / lock screen. It runs in its own task, so the
 * main app is NOT opened.
 */
class CallPopupActivity : ReactActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        // Close a popup of an earlier call, if any.
        current?.takeIf { it !== this }?.finish()
        current = this

        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED)
        }
        super.onCreate(null)
    }

    override fun onDestroy() {
        if (current === this) current = null
        super.onDestroy()
    }

    override fun getMainComponentName(): String = "CallPopup"

    override fun createReactActivityDelegate(): ReactActivityDelegate {
        return ReactActivityDelegateWrapper(
            this,
            BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
            object : DefaultReactActivityDelegate(
                this,
                mainComponentName,
                BuildConfig.IS_NEW_ARCHITECTURE_ENABLED
            ) {
                override fun getLaunchOptions(): Bundle? {
                    val b = Bundle()
                    b.putString(
                        "phone",
                        plainActivity.intent?.getStringExtra(EXTRA_NUMBER) ?: CallPopupConfig.currentNumber
                    )
                    return b
                }
            }
        )
    }

    companion object {
        const val EXTRA_NUMBER = "phone"

        @Volatile
        var current: CallPopupActivity? = null

        fun show(context: Context, number: String) {
            CallPopupConfig.currentNumber = number
            val intent = Intent(context, CallPopupActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)
                putExtra(EXTRA_NUMBER, number)
            }
            context.startActivity(intent)
        }
    }
}
