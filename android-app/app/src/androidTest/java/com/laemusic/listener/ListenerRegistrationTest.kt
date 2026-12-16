package com.laemusic.listener

import android.Manifest
import android.content.Intent
import android.net.Uri
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry
import androidx.test.runner.lifecycle.Stage
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.rule.GrantPermissionRule
import androidx.test.uiautomator.UiDevice
import coil.Coil
import coil.ImageLoader
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.ResponseBody.Companion.toResponseBody
import org.json.JSONArray
import org.json.JSONObject
import org.junit.*
import org.junit.Assert.*
import java.io.File

/** Isolated native UI journeys. Every network request is intercepted, including audio and mail. */
class ListenerRegistrationTest {
    @get:Rule val compose=createEmptyComposeRule()
    @get:Rule val notifications=GrantPermissionRule.grant(Manifest.permission.POST_NOTIFICATIONS)
    private val instrumentation=InstrumentationRegistry.getInstrumentation()
    private val context get()=instrumentation.targetContext
    private lateinit var graph:AppGraph
    private val requests=mutableListOf<String>()
    private val accounts=mutableMapOf("website@test.invalid" to ("77" to "WebsitePassword123"))
    private var emailVerified=false
    private var recoverySent=false
    private var verificationSent=false
    private var resetUsed=false
    private var verifyUsed=false
    private val resetToken="a".repeat(64)
    private val verifyToken="b".repeat(64)
    private fun user(id:String,email:String)=JSONObject().put("id",id).put("display_name","Native test listener").put("email",email)
    private val song get()=Song("42","Shared test song","Fixture artist","9","Gospel praise").json()
    private fun fixture(){
        val client=OkHttpClient.Builder().addInterceptor {chain->
            val req=chain.request();val p=req.url.encodedPath;val raw=okio.Buffer();req.body?.writeTo(raw);val body=runCatching {JSONObject(raw.readUtf8())}.getOrDefault(JSONObject())
            synchronized(requests){requests.add(p)}
            fun response(value:JSONObject,status:Int=200)=Response.Builder().request(req).protocol(Protocol.HTTP_1_1).code(status).message("Isolated auth fixture").body(value.toString().toResponseBody("application/json".toMediaType())).build()
            fun authenticate(id:String,email:String):Response {graph.session.saveFromResponse(req.url,listOf(Cookie.parse(req.url,"lae_listener=synthetic-session; Path=/; Secure; HttpOnly; Max-Age=604800")!!));return response(JSONObject().put("user",user(id,email)))}
            when(p){
                "/api/listener/register"->{val email=body.optString("email").trim().lowercase();if(accounts.containsKey(email))response(JSONObject().put("error","Email already registered as a listener. Sign in instead."),409) else {accounts[email]="7" to body.getString("password");authenticate("7",email)}}
                "/api/listener/login"->{val email=body.optString("email").trim().lowercase();val account=accounts[email];if(account==null||account.second!=body.optString("password"))response(JSONObject().put("error","Incorrect email or password."),401) else authenticate(account.first,email)}
                "/api/listener/me"->graph.session.user?.let {response(JSONObject().put("user",it))} ?: response(JSONObject().put("error","Not signed in"),401)
                "/api/platform/account/security"->response(JSONObject().put("email",graph.session.user?.optString("email")).put("email_verified_at",if(emailVerified)"2026-12-01T00:00:00Z" else JSONObject.NULL).put("email_delivery_enabled",true))
                "/api/platform/account/reset-request"->{recoverySent=true;response(JSONObject().put("message","If an account matches, a password-reset link will be sent. Check your email."))}
                "/api/platform/account/verification-request"->{verificationSent=true;response(JSONObject().put("message","If verification is needed, a link will be sent. Check your email."))}
                "/api/platform/account/reset-password"->{if(body.optString("token")!=resetToken||resetUsed)response(JSONObject().put("error","This account link is invalid or expired. Request a new link."),400) else {resetUsed=true;accounts["website@test.invalid"]="77" to body.getString("newPassword");response(JSONObject().put("message","Password updated. Sign in with your new password."))}}
                "/api/platform/account/verify-email"->{if(body.optString("token")!=verifyToken||verifyUsed)response(JSONObject().put("error","This account link is invalid or expired. Request a new link."),400) else {verifyUsed=true;emailVerified=true;response(JSONObject().put("message","Email address verified."))}}
                "/api/platform/session"->response(JSONObject())
                "/api/platform/discover"->response(JSONObject().put("tracks",JSONArray().put(song)).put("genres",JSONArray()).put("artists",JSONArray()))
                "/api/platform/editorial"->response(JSONObject().put("featured_tracks",JSONArray().put(song)).put("featured_artists",JSONArray()))
                "/api/music/track/42"->response(JSONObject().put("track",song))
                "/api/platform/premium/status"->response(JSONObject().put("active",graph.session.owner=="77"))
                "/api/platform/library"->response(JSONObject().put("likes",JSONArray().put(song)).put("history",JSONArray()).put("playlists",JSONArray().put(JSONObject().put("id","900").put("name","Website playlist"))))
                "/api/listener/song-engagement"->response(JSONObject().put("likes",1).put("comments",0))
                "/api/listener/favorites"->response(JSONObject().put("artists",JSONArray()))
                "/api/platform/premium/playback"->response(JSONObject().put("eligible",false))
                else->{
                    if(p.endsWith("cover-image")||p=="/api/artist/photo")Response.Builder().request(req).protocol(Protocol.HTTP_1_1).code(404).message("No test artwork").body(ByteArray(0).toResponseBody()).build()
                    else if(p.endsWith("/audio"))Response.Builder().request(req).protocol(Protocol.HTTP_1_1).code(200).message("Synthetic audio").body(wav().toResponseBody("audio/wav".toMediaType())).build()
                    else response(JSONObject().put("ok",true))
                }
            }
        }.build()
        instrumentation.runOnMainSync {context.graph.discovery.close()}
        graph=AppGraph(context,client);graph.session.clear();graph.secure.put("pending-listener-song",null);graph.secure.put("queue",null);graph.secure.put("queue-feed",null)
        (context.applicationContext as LaeApplication).graph=graph
        instrumentation.runOnMainSync {graph.discovery.switchAccount();graph.discovery.choose(ListeningPreferences(MusicChoice.BOTH))}
        Coil.setImageLoader(ImageLoader.Builder(context).okHttpClient(client).build())
    }
    private fun wav():ByteArray {val b=java.nio.ByteBuffer.allocate(44+16000*4).order(java.nio.ByteOrder.LITTLE_ENDIAN);b.put("RIFF".toByteArray()).putInt(b.capacity()-8).put("WAVEfmt ".toByteArray()).putInt(16).putShort(1).putShort(1).putInt(8000).putInt(16000).putShort(2).putShort(16).put("data".toByteArray()).putInt(b.capacity()-44);repeat((b.capacity()-44)/2){b.putShort((kotlin.math.sin(2*Math.PI*220*it/8000)*800).toInt().toShort())};return b.array()}
    // ActivityScenario matches its original intent against Activity.getIntent().
    // The app deliberately removes account-link data from that intent. Observe
    // actual lifecycle/UI instead so token scrubbing does not break the harness.
    private fun launch(link:String?=null){context.startActivity(Intent(context,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK).apply {link?.let {data=Uri.parse(it);action=Intent.ACTION_VIEW}});awaitResumed()}
    private fun activities()=Stage.values().flatMap {ActivityLifecycleMonitorRegistry.getInstance().getActivitiesInStage(it)}.filterIsInstance<MainActivity>().distinct()
    private fun awaitResumed(previous:MainActivity?=null){
        val deadline=android.os.SystemClock.uptimeMillis()+30000
        while(android.os.SystemClock.uptimeMillis()<deadline){
            var ready=false
            instrumentation.runOnMainSync {ready=ActivityLifecycleMonitorRegistry.getInstance().getActivitiesInStage(Stage.RESUMED).any {it is MainActivity && it!==previous}}
            if(ready){instrumentation.waitForIdleSync();return}
            android.os.SystemClock.sleep(50)
        }
        error("Listening activity did not resume")
    }
    private fun recreate(){var old:MainActivity?=null;instrumentation.runOnMainSync {old=activities().firstOrNull { !it.isFinishing };old?.recreate() ?: error("No listening activity")};awaitResumed(old)}
    private fun warm(link:String){context.startActivity(Intent(context,MainActivity::class.java).setAction(Intent.ACTION_VIEW).setData(Uri.parse(link)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP))}
    private fun field(label:String,value:String)=compose.onNode(hasSetTextAction() and hasText(label)).performScrollTo().performTextReplacement(value)
    private fun click(text:String)=compose.onNodeWithText(text,useUnmergedTree=true).performScrollTo().performClick()
    private fun sharedVisible(){compose.waitUntil(30000){compose.onAllNodesWithTag("feed-42").fetchSemanticsNodes().isNotEmpty()}}
    private fun capture(name:String){compose.waitForIdle();UiDevice.getInstance(instrumentation).takeScreenshot(File(context.getExternalFilesDir(null),name))}
    @After fun cleanup(){instrumentation.runOnMainSync {activities().filterNot {it.isFinishing||it.isDestroyed}.forEach {it.finish()};context.graph.discovery.close()};context.graph.secure.put("pending-listener-song",null);context.stopService(Intent(context,MusicPlaybackService::class.java));instrumentation.waitForIdleSync()}

    @Test fun sharedSongSurvivesNativeRegistrationAndCookiesSurviveReopening(){
        fixture();launch("https://lae-music.com/discover?track=42");sharedVisible()
        compose.onNodeWithTag("bottom-nav-Profile").performClick();click("Create account")
        field("Display name","Native listener");field("Email address","native@test.invalid");field("Password","NativePassword123");field("Confirm password","NativePassword123")
        compose.onNodeWithTag("auth-submit").performScrollTo().performClick();compose.waitUntil(20000){graph.session.owner=="7"};sharedVisible()
        assertEquals("42",PendingListenerSong(graph.secure).id());assertEquals(2,accounts.size);assertEquals("7",SessionStore(graph.secure).owner);assertTrue(SessionStore(graph.secure).hasListenerCookie())
        recreate();sharedVisible();assertEquals("7",graph.session.owner);capture("shared-song-after-registration.png")
        synchronized(requests){assertEquals(1,requests.count {it=="/api/listener/register"});assertFalse(requests.any {it.contains("checkout")||it.contains("/api/register")})}
    }
    @Test fun existingWebsiteAccountKeepsPremiumPlaylistsAndSharedSongWithoutRegistration(){
        fixture();launch("https://lae-music.com/listen?play=42");sharedVisible();compose.onNodeWithTag("bottom-nav-Profile").performClick();click("Sign in")
        field("Email address","website@test.invalid");field("Password","WebsitePassword123");compose.onNodeWithTag("login-submit").performScrollTo().performClick()
        compose.waitUntil(20000){graph.session.owner=="77"};sharedVisible();compose.onNodeWithTag("bottom-nav-Profile").performClick();compose.waitUntil(20000){compose.onAllNodesWithText("Premium listening is active").fetchSemanticsNodes().isNotEmpty()};capture("native-auth-existing-premium.png")
        compose.onNodeWithTag("bottom-nav-My Music").performClick();compose.waitUntil(15000){compose.onAllNodesWithText("Website playlist").fetchSemanticsNodes().isNotEmpty()};assertEquals(1,accounts.size)
        synchronized(requests){assertFalse(requests.contains("/api/listener/register"));assertFalse(requests.any {it.contains("checkout")})}
    }
    @Test fun passwordRecoveryAndEmailLinksStayInTheAppAndUsedLinksFailSafely(){
        fixture();launch();compose.onNodeWithTag("bottom-nav-Profile").performClick();click("Sign in");click("Forgot password?")
        field("Email address","website@test.invalid");compose.onNodeWithTag("auth-submit").performScrollTo().performClick();compose.waitUntil(15000){recoverySent};compose.onNodeWithTag("auth-message").performScrollTo().assertIsDisplayed()
        warm("https://lae-music.com/recover#token=$resetToken&role=listener");compose.waitUntil(15000){compose.onAllNodesWithText("Set a new password").fetchSemanticsNodes().isNotEmpty()}
        field("New password","ChangedPassword123");field("Confirm new password","ChangedPassword123");compose.onNodeWithTag("account-link-submit").performScrollTo().performClick();compose.waitUntil(15000){resetUsed}
        compose.waitUntil(15000){compose.onAllNodesWithTag("login-submit").fetchSemanticsNodes().isNotEmpty()};field("Email address","website@test.invalid");field("Password","ChangedPassword123");compose.onNodeWithTag("login-submit").performScrollTo().performClick();compose.waitUntil(15000){graph.session.owner=="77"}
        // The verification action is explicit; opening the email link alone does not consume it.
        compose.onNodeWithTag("bottom-nav-Profile").performClick();click("Account security");click("Send verification email");compose.waitUntil(15000){verificationSent}
        warm("https://lae-music.com/verify-email#token=$verifyToken&role=listener");compose.waitUntil(15000){compose.onAllNodesWithTag("account-link-submit").fetchSemanticsNodes().isNotEmpty()};assertFalse(verifyUsed)
        compose.onNodeWithTag("account-link-submit").performScrollTo().performClick();compose.waitUntil(15000){emailVerified};compose.onNodeWithTag("auth-message").performScrollTo().assertIsDisplayed()
        warm("https://lae-music.com/verify-email#token=$verifyToken&role=listener");instrumentation.waitForIdleSync();compose.waitForIdle();compose.onNodeWithTag("account-link-submit").performScrollTo().performClick();compose.waitUntil(15000){compose.onAllNodesWithTag("login-error").fetchSemanticsNodes().isNotEmpty()};compose.onNodeWithTag("account-link-submit").assertIsEnabled()
        synchronized(requests){assertTrue(requests.contains("/api/platform/account/reset-password"));assertTrue(requests.contains("/api/platform/account/verify-email"));assertFalse(requests.any {it.contains(resetToken)||it.contains(verifyToken)})}
    }
}
