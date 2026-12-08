package com.laemusic.listener

import android.content.Context
import android.os.SystemClock
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import android.provider.Settings
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import androidx.work.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.Signature
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec
import java.util.UUID
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

class OfflineRepository(private val context:Context, val api:LaeApi, private val secure:SecureStore) {
    val db=OfflineDatabase(context)
    private val ks=KeyStore.getInstance("AndroidKeyStore").apply {load(null)}
    private val root=File(context.noBackupFilesDir,"protected_music").apply {mkdirs()}
    private val scheduling=ConcurrentHashMap.newKeySet<String>()
    private val enqueueLock=Mutex()
    private fun alias(owner:String)="lae.offline.$owner"
    @Synchronized fun device(owner:String):String = secure.get("device:$owner") ?: UUID.randomUUID().toString().also { secure.put("device:$owner",it) }
    @Synchronized private fun signing(owner:String):java.security.PrivateKey {
        val name=alias(owner)+".proof"
        if(!ks.containsAlias(name)) KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC,"AndroidKeyStore").apply {initialize(KeyGenParameterSpec.Builder(name,KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY).setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1")).setDigests(KeyProperties.DIGEST_SHA256).build());generateKeyPair()}
        return ks.getKey(name,null) as java.security.PrivateKey
    }
    @Synchronized fun mediaKey(owner:String):SecretKey {
        val name=alias(owner)+".audio"
        return ks.getKey(name,null) as? SecretKey ?: KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").apply {init(KeyGenParameterSpec.Builder(name,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setRandomizedEncryptionRequired(false).build())}.generateKey()
    }
    suspend fun register(owner:String) {
        require(api.session.owner==owner) {"Sign in to this listening account"};signing(owner)
        val key=ks.getCertificate(alias(owner)+".proof").publicKey as ECPublicKey
        fun coord(v:java.math.BigInteger)=OfflineProtocol.encode(v.toByteArray().let { bytes -> ByteArray(32).also { a -> val start=(bytes.size-32).coerceAtLeast(0);bytes.copyInto(a,32-(bytes.size-start),start) } })
        val jwk=JSONObject().put("kty","EC").put("crv","P-256").put("x",coord(key.w.affineX)).put("y",coord(key.w.affineY))
        try { api.json("/api/platform/offline/register",JSONObject().put("device_id",device(owner)).put("public_jwk",jwk).put("label","LAE-MUSIC Android · ${android.os.Build.MODEL.take(40)}"),"android-register-${device(owner)}") } catch(e:ApiException) { if(e.status in listOf(403,404))deny(owner);throw e }
    }
    private fun anchor(server:Long) { secure.put("offline-clock",JSONObject().put("server",server).put("wall",System.currentTimeMillis()).put("elapsed",SystemClock.elapsedRealtime()).put("boot",Settings.Global.getInt(context.contentResolver,Settings.Global.BOOT_COUNT,-1)).toString()) }
    fun clock():Long {
        val a=secure.get("offline-clock")?.let(::JSONObject) ?: error("Reconnect to check your listening licence")
        val boot=Settings.Global.getInt(context.contentResolver,Settings.Global.BOOT_COUNT,-1)
        val wall=System.currentTimeMillis();require(wall>=a.getLong("wall")-60000) {"Reconnect after changing the device clock"}
        val time=if(a.getInt("boot")==boot) a.getLong("server")+SystemClock.elapsedRealtime()-a.getLong("elapsed") else a.getLong("server")+wall-a.getLong("wall")
        val high=secure.get("offline-highwater")?.toLongOrNull() ?: 0;require(time>=high-60000) {"Reconnect to refresh your offline licence"}
        secure.put("offline-highwater",maxOf(time,high).toString());return time
    }
    suspend fun proof(owner:String,action:String,payload:JSONObject):JSONObject {
        require(api.session.owner==owner)
        val c=api.json("/api/platform/offline/challenge",JSONObject().put("device_id",device(owner)).put("action",action));anchor(c.getLong("server_ms"))
        val message=JSONObject().put("v",1).put("device_id",device(owner)).put("nonce",c.getString("nonce")).put("action",action).put("payload",payload)
        val signature=Signature.getInstance("SHA256withECDSA").apply {initSign(signing(owner));update(OfflineProtocol.canonical(message).toByteArray())}.sign()
        return JSONObject().put("device_id",device(owner)).put("nonce",c.getString("nonce")).put("payload",payload).put("signature",OfflineProtocol.encode(OfflineProtocol.derToRaw(signature)))
    }
    fun allowed(owner:String)=secure.get("offline-denied:$owner")!="true"
    fun deny(owner:String){secure.put("offline-denied:$owner","true")}
    fun verify(owner:String,licence:JSONObject):JSONObject {
        require(allowed(owner)) {"Reconnect to renew Premium access. Your saved songs have not been deleted."}
        return validateToken(owner,licence)
    }
    private fun validateToken(owner:String,licence:JSONObject):JSONObject {
        require(api.session.owner==owner) {"Sign in to the account that saved this song"}
        val token=licence.getJSONObject("token");val key=secure.get("offline-key:"+token.getString("kid"))?.let(::JSONObject) ?: error("Reconnect to verify the offline signing key")
        val valid=Signature.getInstance("SHA256withECDSA").run {initVerify(OfflineProtocol.publicKey(key));update(token.getString("payload").toByteArray());verify(OfflineProtocol.rawToDer(OfflineProtocol.decode(token.getString("signature"))))};require(valid) {"The offline licence could not be verified"}
        val p=JSONObject(String(OfflineProtocol.decode(token.getString("payload"))))
        require(p.getString("kid")==token.getString("kid") && p.getString("listener_id")==owner && p.getString("device_id")==device(owner)) {"This song belongs to another account or device"}
        require(clock() in p.getLong("issued_ms") until p.getLong("until_ms")) {"Reconnect to refresh Premium access. Your saved song is still stored."}
        return p
    }
    suspend fun grant(owner:String,song:Song,includeMedia:Boolean):JSONObject {
        try {val r=api.json("/api/platform/offline/grant",proof(owner,"grant",JSONObject().put("track_id",song.id).put("include_media",includeMedia)),LaeApi.key());anchor(r.getLong("server_ms"));secure.put("offline-key:"+r.getJSONObject("token").getString("kid"),r.getJSONObject("public_key").toString());validateToken(owner,r);secure.put("offline-denied:$owner",null);return r}catch(e:ApiException){if(e.status==403 || e.status==404 && e.message.orEmpty().contains("device",ignoreCase=true))deny(owner);if(e.status==404 && !e.message.orEmpty().contains("device",ignoreCase=true))db.unavailable(owner,song.id);throw e}
    }
    fun file(owner:String,track:String,part:Boolean=false)=File(root,"$owner-$track.lae"+(if(part)".part" else ""))
    fun binding(owner:String,song:Song,p:JSONObject)="$owner:${song.id}:${p.getString("asset_hash")}"
    /** Reconcile persisted rows with the real scheduler, including pre-start failures.
     * Never manufacture completion or change an old/replaced worker's new row. */
    fun downloads(owner:String):List<SavedSong> {
        val manager=WorkManager.getInstance(context)
        val candidates=db.rows(owner).filter {it.status in listOf("queued","starting","downloading") && it.work!=null && !scheduling.contains(it.work)}
        val jobs=manager.getWorkInfosByTag("account:$owner").get(5,TimeUnit.SECONDS).associateBy {it.id.toString()}
        for(row in candidates) {
            val work=row.work ?: continue
            if(scheduling.contains(work))continue
            val job=jobs[work]
            when(job?.state) {
                WorkInfo.State.FAILED -> db.progress(owner,row.song.id,work,"failed",0,job.outputData.getString("error") ?: "Android could not start or finish this download. Please retry.",onlyActive=true)
                WorkInfo.State.CANCELLED -> db.progress(owner,row.song.id,work,"cancelled",0,"Download cancelled. Tap Retry to save it again.",onlyActive=true)
                WorkInfo.State.SUCCEEDED -> db.progress(owner,row.song.id,work,"failed",0,"The completed download record is missing. Please retry.",onlyActive=true)
                null -> db.progress(owner,row.song.id,work,"failed",0,"The scheduled download was interrupted. Please retry.",onlyActive=true)
                else -> Unit
            }
        }
        val network=context.getSystemService(ConnectivityManager::class.java)
        val online=network.getNetworkCapabilities(network.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)==true
        return db.rows(owner).map {row->if(row.status=="queued")row.copy(error=if(!online)"Waiting for an internet connection" else "Waiting for Android to start · you can cancel or retry") else row}
    }
    fun requireSpace(bytes:Long) {
        require(bytes in 1..20971520) {"This song exceeds the offline download limit"}
        require(root.usableSpace>=bytes+1048576) {"Not enough device storage. Free some space and retry."}
    }
    suspend fun enqueue(song:Song) = withContext(Dispatchers.IO) { enqueueLock.withLock {
        val owner=api.session.owner ?: error("Sign in to save songs")
        val premium=api.json("/api/platform/premium/status");if(!premium.optBoolean("active"))deny(owner);require(premium.optBoolean("active")) {"Premium listening is required to save songs"}
        val rows=downloads(owner);require(rows.none {it.song.id==song.id && it.status in listOf("ready","queued","starting","downloading")}) {"This song is already saved or being downloaded"};require(rows.count { it.song.id!=song.id }<100) {"Your offline library is full"}
        require(rows.sumOf { if(it.file.isNotEmpty())File(it.file).length() else 0L }<262144000) {"Free some offline storage before saving more music"}
        // This is a user-requested transfer. A generic storage-low scheduler
        // constraint could hold it forever without ever entering the worker.
        // Check real space explicitly, then request prompt WorkManager execution.
        requireSpace(20971520)
        val request=OneTimeWorkRequestBuilder<OfflineDownloadWorker>().setInputData(workDataOf("owner" to owner,"song" to song.json().toString())).setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST).addTag("account:$owner").build()
        val work=request.id.toString();scheduling.add(work)
        try {
            db.save(owner,song,"queued",work=work)
            WorkManager.getInstance(context).enqueueUniqueWork("download:$owner:${song.id}",ExistingWorkPolicy.REPLACE,request).result.get(15,TimeUnit.SECONDS)
        } catch(e:Exception) {
            WorkManager.getInstance(context).cancelWorkById(request.id)
            db.progress(owner,song.id,work,"failed",0,"Android could not schedule the download. Please retry.",onlyActive=true)
            throw IllegalStateException("Android could not schedule the download. Please retry.",e)
        } finally {scheduling.remove(work)}
    } }
    suspend fun refresh() = withContext(Dispatchers.IO) {
        val owner=api.session.owner ?: return@withContext
        val ready=db.rows(owner).filter { it.status=="ready" }
        if(ready.isEmpty())return@withContext
        register(owner)
        for(row in ready) { val r=grant(owner,row.song,false);val p=verify(owner,r);val old=JSONObject(String(OfflineProtocol.decode(row.licence!!.getJSONObject("token").getString("payload"))));require(p.getString("asset_hash")==old.getString("asset_hash")) {"This song was updated. Save it again."};db.renew(owner,row.song.id,r) }
        sync(owner)
    }
    suspend fun sync(owner:String) {val events=db.events(device(owner));if(events.isEmpty())return;api.json("/api/platform/offline/sync",proof(owner,"sync",JSONObject().put("events",JSONArray(events))),LaeApi.key());db.acknowledge(device(owner),events.last().getLong("sequence"))}
    @Synchronized fun complete(owner:String,song:Song,work:String,part:File,licence:JSONObject) {
        require(api.session.owner==owner && db.rows(owner).any {it.song.id==song.id && it.work==work && it.status=="downloading"}) {"Download was paused or removed"}
        require(part.renameTo(file(owner,song.id))) {"Could not save to device storage"}
        db.progress(owner,song.id,work,"ready",100,licence=licence,file=file(owner,song.id).absolutePath)
    }
    @Synchronized private fun stop(owner:String,song:Song,status:String) {
        val row=db.rows(owner).firstOrNull {it.song.id==song.id} ?: return
        if(row.status=="ready")return
        // Detach the work token first, so a late callback cannot revive a row.
        db.save(owner,song,status)
        WorkManager.getInstance(context).cancelUniqueWork("download:$owner:${song.id}")
    }
    fun pause(owner:String,song:Song)=stop(owner,song,"paused")
    fun cancel(owner:String,song:Song)=stop(owner,song,"cancelled")
    @Synchronized fun delete(owner:String,song:Song) {WorkManager.getInstance(context).cancelUniqueWork("download:$owner:${song.id}");file(owner,song.id).delete();file(owner,song.id,true).delete();db.remove(owner,song.id)}
}
