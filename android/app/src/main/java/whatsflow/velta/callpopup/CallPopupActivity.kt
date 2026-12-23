package whatsflow.velta.callpopup

import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.MotionEvent
import android.view.ViewGroup
import android.view.WindowManager
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate
import expo.modules.ReactActivityDelegateWrapper
import whatsflow.velta.BuildConfig
import java.lang.ref.WeakReference

/**
 * Hosts the React "CallPopup" card. The window is only ~60% of the screen height and NOT touch-modal,
 * so taps outside it reach the dialer / other apps directly (and also turn the card into the bubble).
 */
class CallPopupActivity : ReactActivity() {
    companion object {
        @JvmStatic var current: WeakReference<CallPopupActivity>? = null
    }

    private var handled = false

    override fun getMainComponentName(): String = "CallPopup"

    override fun createReactActivityDelegate(): ReactActivityDelegate =
        ReactActivityDelegateWrapper(
            this,
            BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
            DefaultReactActivityDelegate(this, mainComponentName, BuildConfig.IS_NEW_ARCHITECTURE_ENABLED)
        )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(null)
        current = WeakReference(this)
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            )
        }
        window.addFlags(
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH
        )
        window.setGravity(Gravity.TOP)
        setExpanded(false)
    }

    /** big window for the edit form, normal (top 60%) window for the card */
    fun setExpanded(expanded: Boolean) {
        runOnUiThread {
            val h = if (expanded) ViewGroup.LayoutParams.MATCH_PARENT
            else (resources.displayMetrics.heightPixels * 0.6).toInt()
            window.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, h)
        }
    }

    /** card -> bubble. The bubble lives in BubbleService until its X is pressed. */
    fun minimize() {
        runOnUiThread {
            if (handled) return@runOnUiThread
            handled = true
            BubbleService.send(this, BubbleService.ACTION_SHOW)
            finish()
            overridePendingTransition(0, 0)
        }
    }

    /** only used by the bubble's X / closePopup(): close the card without showing a bubble */
    fun closeOnly() {
        runOnUiThread {
            handled = true
            finish()
            overridePendingTransition(0, 0)
        }
    }

    // user tapped outside the card (call screen, another app, ...) -> bubble
    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (event.action == MotionEvent.ACTION_OUTSIDE) {
            minimize()
            return true
        }
        return super.onTouchEvent(event)
    }

    // card went to background (home, recents, call screen came up, ...) -> bubble
    override fun onStop() {
        super.onStop()
        if (!handled) minimize()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        minimize()
    }

    override fun onDestroy() {
        super.onDestroy()
        if (current?.get() === this) current = null
    }
}
