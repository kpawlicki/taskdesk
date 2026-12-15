package dev.taskdesk.mobile

import android.content.Context
import android.content.ContextWrapper
import android.content.SharedPreferences
import java.io.File

/**
 * A Context for plain JVM tests of what the app keeps on the phone (ServerFiles, Drafts): files under
 * `root` and SharedPreferences in memory, per name. Everything else is android.jar's stub (returnDefaultValues).
 */
class FakeContext(private val root: File) : ContextWrapper(null) {
    private val prefs = mutableMapOf<String, FakePrefs>()

    override fun getApplicationContext(): Context = this
    override fun getFilesDir(): File = File(root, "files").apply { mkdirs() }
    override fun getNoBackupFilesDir(): File = File(root, "no_backup").apply { mkdirs() }
    override fun getSharedPreferences(name: String, mode: Int): SharedPreferences = synchronized(prefs) { prefs.getOrPut(name) { FakePrefs() } }
}

/** SharedPreferences in memory: an edit lands on commit or apply. */
class FakePrefs : SharedPreferences {
    private val map = mutableMapOf<String, Any?>()

    @Synchronized override fun getAll(): Map<String, *> = map.toMap()
    @Synchronized override fun getString(key: String, defValue: String?): String? = map[key] as? String ?: defValue
    @Suppress("UNCHECKED_CAST")
    @Synchronized override fun getStringSet(key: String, defValues: MutableSet<String>?): MutableSet<String>? = (map[key] as? Set<String>)?.toMutableSet() ?: defValues
    @Synchronized override fun getInt(key: String, defValue: Int): Int = map[key] as? Int ?: defValue
    @Synchronized override fun getLong(key: String, defValue: Long): Long = map[key] as? Long ?: defValue
    @Synchronized override fun getFloat(key: String, defValue: Float): Float = map[key] as? Float ?: defValue
    @Synchronized override fun getBoolean(key: String, defValue: Boolean): Boolean = map[key] as? Boolean ?: defValue
    @Synchronized override fun contains(key: String): Boolean = key in map
    override fun edit(): SharedPreferences.Editor = Editor()
    override fun registerOnSharedPreferenceChangeListener(listener: SharedPreferences.OnSharedPreferenceChangeListener?) {}
    override fun unregisterOnSharedPreferenceChangeListener(listener: SharedPreferences.OnSharedPreferenceChangeListener?) {}

    private inner class Editor : SharedPreferences.Editor {
        private val puts = mutableMapOf<String, Any?>()
        private val removes = mutableSetOf<String>()
        private var clear = false

        override fun putString(key: String, value: String?): SharedPreferences.Editor = apply { puts[key] = value }
        override fun putStringSet(key: String, values: MutableSet<String>?): SharedPreferences.Editor = apply { puts[key] = values?.toSet() }
        override fun putInt(key: String, value: Int): SharedPreferences.Editor = apply { puts[key] = value }
        override fun putLong(key: String, value: Long): SharedPreferences.Editor = apply { puts[key] = value }
        override fun putFloat(key: String, value: Float): SharedPreferences.Editor = apply { puts[key] = value }
        override fun putBoolean(key: String, value: Boolean): SharedPreferences.Editor = apply { puts[key] = value }
        override fun remove(key: String): SharedPreferences.Editor = apply { removes += key }
        override fun clear(): SharedPreferences.Editor = apply { clear = true }
        override fun commit(): Boolean {
            synchronized(this@FakePrefs) {
                if (clear) map.clear()
                removes.forEach { map.remove(it) }
                puts.forEach { (k, v) -> if (v == null) map.remove(k) else map[k] = v }
            }
            return true
        }
        override fun apply() { commit() }
    }
}
