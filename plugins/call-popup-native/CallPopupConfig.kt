package __PACKAGE__.callpopup

/** Small shared state between the receiver, the popup activity and the JS module. */
object CallPopupConfig {
    const val PREFS = "call_popup_prefs"
    const val KEY_ENABLED = "enabled"

    /** Number of the call that is currently being shown in the popup. */
    @Volatile var currentNumber: String? = null

    /** Used to ignore the duplicate PHONE_STATE broadcasts Android sends for one call. */
    @Volatile var lastNumber: String? = null
    @Volatile var lastAt: Long = 0L
}
