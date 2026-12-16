package com.laemusic.listener

import kotlinx.coroutines.runBlocking
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.ResponseBody.Companion.toResponseBody
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

private class MemoryValues:PrivateValues {
    val values=mutableMapOf<String,String>()
    override fun put(name:String,value:String?){if(value==null)values.remove(name) else values[name]=value}
    override fun get(name:String)=values[name]
}
class ListenerAuthTest {
    private val token="a".repeat(64)
    @Test fun onlySupportedHttpsLinksAndUnambiguousDestinationsAreAccepted(){
        assertEquals(ListenerLink.Song("42"),ListenerLinks.parse("https://lae-music.com/discover?track=42"))
        assertEquals(ListenerLink.Song("42"),ListenerLinks.parse("https://lae-music.com/listen?play=42"))
        for(raw in listOf("http://lae-music.com/discover?track=42","https://evil.invalid/discover?track=42","https://lae-music.com.evil.invalid/discover?track=42","https://name@lae-music.com/discover?track=42","https://lae-music.com:8443/discover?track=42","https://lae-music.com/checkout?track=42","https://lae-music.com/discover?track=../2","https://lae-music.com/discover?track=42&track=43","https://lae-music.com/discover?track=42&play=43"))assertNull(raw,ListenerLinks.parse(raw))
    }
    @Test fun accountLinksKeepSecretsInFragmentsAndRequireRealRoles(){
        val link=ListenerLinks.parse("https://lae-music.com/recover#token=$token&role=listener") as ListenerLink.Account
        assertEquals("reset_password",link.purpose);assertEquals("listener",link.role);assertEquals(token,link.token);assertFalse(link.toString().contains(token))
        assertEquals("verify_email",(ListenerLinks.parse("https://lae-music.com/verify-email#role=artist&token=$token") as ListenerLink.Account).purpose)
        for(raw in listOf("https://lae-music.com/recover?token=$token&role=listener","https://lae-music.com/recover#token=bad&role=listener","https://lae-music.com/recover#token=$token&role=admin","https://lae-music.com/recover#token=$token&role=listener&role=artist"))assertNull(ListenerLinks.parse(raw))
    }
    @Test fun songDestinationSurvivesNewObjectsAndExpiresWithoutKeepingCredentials(){
        val store=MemoryValues();var now=1000000L;PendingListenerSong(store){now}.save("81")
        assertEquals("81",PendingListenerSong(store){now}.id());assertEquals(setOf("pending-listener-song"),store.values.keys)
        now+=8*86400000L;assertNull(PendingListenerSong(store){now}.id());assertTrue(store.values.isEmpty())
    }
    @Test fun encryptedSessionAdapterRestoresCookiesAndIgnoresExpiredOrForeignCookies(){
        val store=MemoryValues();val origin="https://lae-music.com/".toHttpUrl();val session=SessionStore(store)
        session.saveFromResponse(origin,listOf(Cookie.parse(origin,"lae_listener=test-cookie; Path=/; Secure; HttpOnly; Max-Age=604800")!!));session.signedIn(JSONObject().put("id","7").put("email","existing@test.invalid"))
        val reopened=SessionStore(store);assertEquals("7",reopened.owner);assertTrue(reopened.hasListenerCookie());assertEquals("test-cookie",reopened.loadForRequest(origin).single().value)
        assertTrue(reopened.loadForRequest("https://evil.invalid/".toHttpUrl()).isEmpty())
        reopened.saveFromResponse(origin,listOf(Cookie.parse(origin,"lae_listener=; Path=/; Secure; Max-Age=0")!!));assertFalse(reopened.hasListenerCookie());reopened.clear();assertNull(SessionStore(store).owner)
    }
    @Test fun corruptCachedDataDoesNotCrashAndOldSessionChecksCannotEraseANewLogin(){
        val store=MemoryValues();store.put("listener","broken");store.put("cookies","broken");val s=SessionStore(store);assertNull(s.owner)
        val revision=s.revision;s.signedIn(JSONObject().put("id","new-account"));assertFalse(s.restoreIfCurrent(revision,null));assertEquals("new-account",s.owner)
    }
    private class ApiFixture {
        val values=MemoryValues();val session=SessionStore(values);val requests=mutableListOf<Pair<Request,JSONObject>>()
        var status=200;var respond:(Request)->JSONObject={JSONObject().put("user",JSONObject().put("id","7").put("email","listener@test.invalid"))}
        val api=LaeApi(session,OkHttpClient.Builder().addInterceptor {chain->
            val r=chain.request();val buffer=okio.Buffer();r.body?.writeTo(buffer);requests.add(r to JSONObject(buffer.readUtf8().ifBlank {"{}"}))
            Response.Builder().request(r).protocol(Protocol.HTTP_1_1).code(status).message("Isolated test").body(respond(r).toString().toResponseBody("application/json".toMediaType())).build()
        }.build())
    }
    @Test fun registrationUsesExistingListenerEndpointAndPreservesPasswordBytes()=runBlocking {
        val f=ApiFixture();val password=" Exact password 123 "
        f.api.register(" New listener "," listener@test.invalid ",password,password,"42")
        val(r,b)=f.requests.single();assertEquals("/api/listener/register",r.url.encodedPath);assertEquals("POST",r.method);assertEquals(password,b.getString("password"));assertEquals(password,b.getString("confirmPassword"));assertEquals("42",b.getString("ref"));assertEquals("New listener",b.getString("name"));assertEquals("7",f.session.owner);assertFalse(f.values.values.toString().contains(password))
    }
    @Test fun invalidRegistrationIsNotSentAndDuplicateEmailsAreNotRetriedAsNewAccounts()=runBlocking {
        val f=ApiFixture();try{f.api.register("Name","user@test.invalid","DifferentPass123","MismatchPass123");fail()}catch(_:IllegalArgumentException){};assertTrue(f.requests.isEmpty())
        f.status=409;f.respond={JSONObject().put("error","Email already registered as a listener. Sign in instead.")}
        try{f.api.register("Name","existing@test.invalid","ExistingPass123","ExistingPass123");fail()}catch(e:ApiException){assertEquals(409,e.status)}
        assertEquals(1,f.requests.size);assertNull(f.session.owner)
    }
    @Test fun existingListenerSignInUsesTheSharedBackendAndArtistConnectionIsExplicit()=runBlocking {
        val f=ApiFixture();f.api.login(" listener@test.invalid ","Existing password 123");assertEquals("/api/listener/login",f.requests.single().first.url.encodedPath);assertEquals("7",f.session.owner)
        f.requests.clear();f.api.login("artist@test.invalid","ExistingArtist123",true)
        assertEquals(listOf("/api/login","/api/platform/account/roles","/api/listener/me"),f.requests.map {it.first.url.encodedPath});assertTrue(f.requests[1].second.getBoolean("confirm"));assertEquals("artist",f.requests[1].first.url.queryParameter("role"));assertFalse(f.requests.any {it.first.url.encodedPath.contains("register")})
    }
    @Test fun recoveryVerificationAndResetUseExistingSecurePostContracts()=runBlocking {
        val f=ApiFixture();f.api.requestRecovery(" listener@test.invalid ");assertEquals("/api/platform/account/reset-request",f.requests.last().first.url.encodedPath);assertFalse(f.requests.last().second.has("role"))
        f.api.requestVerification();assertEquals("listener",f.requests.last().first.url.queryParameter("role"))
        f.respond={JSONObject().put("ok",true).put("message","Password updated.")};f.session.signedIn(JSONObject().put("id","7"))
        f.api.consumeAccountLink(ListenerLink.Account("reset_password",token,"listener"),"New password 123")
        val(r,b)=f.requests.last();assertEquals("/api/platform/account/reset-password",r.url.encodedPath);assertFalse(r.url.toString().contains(token));assertEquals(token,b.getString("token"));assertEquals("New password 123",b.getString("newPassword"));assertNull(f.session.owner);assertFalse(f.values.values.toString().contains(token))
    }
    @Test fun expiredOnlineSessionsAreClearedButNetworkErrorsKeepOfflineAccountContext()=runBlocking {
        val f=ApiFixture();f.session.signedIn(JSONObject().put("id","7"));f.status=503;f.respond={JSONObject().put("error","Temporary outage")}
        try{f.api.restoreListener();fail()}catch(_:ApiException){};assertEquals("7",f.session.owner)
        f.status=401;assertNull(f.api.restoreListener());assertNull(f.session.owner)
    }
}
