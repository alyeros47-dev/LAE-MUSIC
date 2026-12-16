package com.laemusic.listener

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import org.json.JSONArray
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

interface PrivateValues {fun put(name:String,value:String?);fun get(name:String):String?}
class SecureStore(context: Context):PrivateValues {
    private val prefs = context.getSharedPreferences("private_session", Context.MODE_PRIVATE)
    private val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    @Synchronized private fun key(): SecretKey = (ks.getKey("lae.session.v1", null) as? SecretKey) ?: KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
        init(KeyGenParameterSpec.Builder("lae.session.v1", KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
    }.generateKey()
    @Synchronized override fun put(name: String, value: String?) {
        if (value == null) { prefs.edit().remove(name).commit(); return }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()); updateAAD(name.toByteArray()) }
        prefs.edit().putString(name, Base64.encodeToString(cipher.iv + cipher.doFinal(value.toByteArray()), Base64.NO_WRAP)).commit()
    }
    @Synchronized override fun get(name: String): String? = prefs.getString(name, null)?.let { encoded ->
        try { val bytes = Base64.decode(encoded, Base64.NO_WRAP); val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes.copyOfRange(0, 12))); updateAAD(name.toByteArray()) }; String(cipher.doFinal(bytes.copyOfRange(12, bytes.size))) }
        catch (_: Exception) { null }
    }
}
class SessionStore(val secure: PrivateValues) : CookieJar {
    @Volatile var user: JSONObject? = secure.get("listener")?.let {runCatching {JSONObject(it).takeIf {u->u.optString("id").isNotBlank()&&u.optString("id")!="null"}}.getOrNull()}; private set
    @Volatile var revision:Long=0;private set
    private val host = okhttp3.HttpUrl.Builder().scheme("https").host("lae-music.com").build()
    private var cookies = runCatching {secure.get("cookies")?.let(::JSONArray)?.let { a -> (0 until a.length()).mapNotNull { Cookie.parse(host, a.getString(it)) } }.orEmpty()}.getOrDefault(emptyList())
    @Synchronized override fun saveFromResponse(url: HttpUrl, newCookies: List<Cookie>) {
        if (url.host != host.host) return
        cookies = (cookies.filterNot { old -> newCookies.any { it.name == old.name } } + newCookies).filter { it.expiresAt > System.currentTimeMillis() && it.matches(host) }
        secure.put("cookies", JSONArray(cookies.map { it.toString() }).toString())
    }
    @Synchronized override fun loadForRequest(url: HttpUrl) = if (url.host == host.host) cookies.filter { it.matches(url) && it.expiresAt > System.currentTimeMillis() } else emptyList()
    @Synchronized fun signedIn(user: JSONObject) { require(user.optString("id").isNotBlank() && user.optString("id")!="null");this.user = user;revision++;secure.put("listener", user.toString()) }
    @Synchronized fun clear() { user = null;revision++;cookies = emptyList(); secure.put("listener", null); secure.put("cookies", null) }
    @Synchronized fun restoreIfCurrent(expected:Long,value:JSONObject?):Boolean {if(revision!=expected)return false;if(value==null)clear() else signedIn(value);return true}
    fun hasListenerCookie()=loadForRequest(host).any {it.name=="lae_listener"}
    val owner get() = user?.optString("id")?.takeIf { it.isNotBlank() }
}
