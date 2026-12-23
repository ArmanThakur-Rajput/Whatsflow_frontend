package whatsflow.velta.callpopup

import android.content.Context

object CallPopupState {
    @Volatile var number: String? = null
    @Volatile var lastRingNumber: String? = null
    @Volatile var label: String = "📞"
    @Volatile var color: Int = 0xFF2563EB.toInt()
    @Volatile var bubbleX: Int = -1
    @Volatile var bubbleY: Int = -1

    private const val PREFS = "call_popup_prefs"
    fun isEnabled(c: Context): Boolean = c.getSharedPreferences(PREFS, 0).getBoolean("enabled", false)
    fun setEnabled(c: Context, v: Boolean) {
        c.getSharedPreferences(PREFS, 0).edit().putBoolean("enabled", v).apply()
    }
}
