package com.laemusic.listener

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.MediaType.Companion.toMediaType
import org.json.JSONObject
import java.net.URLEncoder
import java.util.UUID
import java.util.concurrent.TimeUnit

class ApiException(val status: Int, message: String) : Exception(message)
class LaeApi(val session: SessionStore, transport:OkHttpClient?=null) {
    val client = (transport ?: OkHttpClient.Builder().connectTimeout(15, TimeUnit.SECONDS).readTimeout(40, TimeUnit.SECONDS).followRedirects(false).followSslRedirects(false).build()).newBuilder().cookieJar(session).build()
    suspend fun json(path: String, data: JSONObject? = null, key: String? = null): JSONObject = withContext(Dispatchers.IO) {
        require(path.startsWith("/api/"))
        val request = Request.Builder().url(BuildConfig.API_ORIGIN + path).header("Accept", "application/json").header("Origin", BuildConfig.API_ORIGIN).header("User-Agent", "LAE-MUSIC-Android/${BuildConfig.VERSION_NAME}")
        if (data != null) request.post(data.toString().toRequestBody("application/json".toMediaType()))
        if (key != null) request.header("Idempotency-Key", key)
        // Bound JSON requests even if a server keeps a connection alive. Media
        // downloads use the original client and retain their existing limits.
        val call=client.newCall(request.build()).apply {timeout().timeout(45,TimeUnit.SECONDS)}
        call.execute().use { r ->
            val text = r.body?.string().orEmpty(); val value = runCatching { JSONObject(text) }.getOrNull()
            if (!r.isSuccessful) throw ApiException(r.code, value?.optString("error")?.takeIf {it.isNotBlank()}?.take(240) ?: "Unable to connect. Please try again.")
            value ?: throw ApiException(502, "The server returned an unreadable response.")
        }
    }
    suspend fun discover(query: String = "", genre: String = "", sort: String = "new", cursor: String? = null): DiscoveryPage {
        val x = json("/api/platform/discover?limit=30&q=${enc(query)}&genre=${enc(genre)}&sort=$sort" + (cursor?.let { "&cursor=${enc(it)}" } ?: ""))
        return DiscoveryPage(x.songs(), x.optString("next_cursor").takeIf { it.isNotBlank() && it != "null" }, x.optJSONArray("genres")?.objects()?.map { it.getString("genre") }.orEmpty(), x.optJSONArray("artists")?.objects().orEmpty())
    }
    suspend fun login(email: String, password: String, connectArtist:Boolean=false) {
        val credentials=JSONObject().put("email",email.trim()).put("password",password)
        if(connectArtist) {
            json("/api/login",credentials)
            json("/api/platform/account/roles?role=artist",JSONObject().put("confirm",true).put("currentPassword",password))
            session.signedIn(json("/api/listener/me").getJSONObject("user"))
        } else session.signedIn(json("/api/listener/login",credentials).getJSONObject("user"))
    }
    suspend fun register(name:String,email:String,password:String,confirmation:String,referral:String="") {
        require(name.trim().length in 2..100){"Enter a name of 2–100 characters."}
        require(password.length in 10..128){"Use a password of 10–128 characters."}
        require(password==confirmation){"Passwords do not match."}
        val body=JSONObject().put("name",name.trim()).put("email",email.trim()).put("password",password).put("confirmPassword",confirmation)
        if(referral.isNotBlank())body.put("ref",referral.trim())
        session.signedIn(json("/api/listener/register",body).getJSONObject("user"))
    }
    suspend fun restoreListener():JSONObject? {
        if(session.user==null&&!session.hasListenerCookie())return null
        val revision=session.revision
        try {val user=json("/api/listener/me").getJSONObject("user");session.restoreIfCurrent(revision,user)}
        catch(e:ApiException){if(e.status==401)session.restoreIfCurrent(revision,null) else throw e}
        return session.user
    }
    suspend fun requestRecovery(email:String)=json("/api/platform/account/reset-request",JSONObject().put("email",email.trim()))
    suspend fun security()=json("/api/platform/account/security?role=listener")
    suspend fun requestVerification()=json("/api/platform/account/verification-request?role=listener",JSONObject())
    suspend fun consumeAccountLink(link:ListenerLink.Account,newPassword:String=""):JSONObject {
        require(link.purpose in setOf("reset_password","verify_email") && link.role in setOf("listener","artist") && Regex("[a-f0-9]{64}").matches(link.token)){"This account link is invalid. Request a new link."}
        val body=JSONObject().put("role",link.role).put("token",link.token)
        if(link.purpose=="reset_password"){require(newPassword.length in 10..128){"Use a password of 10–128 characters."};body.put("newPassword",newPassword)}
        val result=json("/api/platform/account/"+if(link.purpose=="reset_password")"reset-password" else "verify-email",body)
        if(link.purpose=="reset_password")session.clear()
        return result
    }
    suspend fun engagement(song: Song): Engagement {
        val x = json("/api/listener/song-engagement?trackId=${song.id}")
        // The deployed platform already exposes the listener's saved artists.
        // Guest engagement must not depend on an authenticated follow lookup.
        val following = if (session.owner == null) false else runCatching {
            json("/api/listener/favorites").getJSONArray("artists").objects().any { it.optString("id") == song.artistId }
        }.getOrDefault(false)
        return Engagement(x.optInt("likes"), x.optInt("comments"), x.optBoolean("liked"), following)
    }
    companion object { fun enc(s: String): String = URLEncoder.encode(s, "UTF-8"); fun key() = UUID.randomUUID().toString() }
}
