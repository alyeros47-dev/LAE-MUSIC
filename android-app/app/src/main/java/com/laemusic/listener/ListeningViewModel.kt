package com.laemusic.listener

import android.app.Application
import android.content.ComponentName
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import androidx.core.content.ContextCompat
import androidx.work.WorkManager
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONObject

enum class Destination(val title:String) { HOME("Home"), DISCOVER("Discover"), MUSIC("My Music"), DOWNLOADS("Downloads"), PROFILE("Profile") }
data class ListeningState(
    val tab:Destination=Destination.DISCOVER,val explore:Boolean=false,val tracks:List<Song> = emptyList(),val genres:List<String> = emptyList(),val artists:List<JSONObject> = emptyList(),
    val releases:List<Song> = emptyList(),val results:List<Song> = emptyList(),val featuredSongs:List<Song> = emptyList(),val collectionTitle:String="",
    val preferences:ListeningPreferences?=null,val editingPreferences:Boolean=false,val recommendations:List<Song> = emptyList(),val personalizedDiscovery:Boolean=true,val discoveryLoading:Boolean=false,
    val query:String="",val genre:String="",val loading:Boolean=true,val message:String?=null,val current:String?=null,val playing:Boolean=false,val buffering:Boolean=false,val position:Long=0,val duration:Long=0,
    val user:JSONObject?=null,val premium:JSONObject?=null,val likes:List<Song> = emptyList(),val history:List<Song> = emptyList(),val playlists:List<JSONObject> = emptyList(),val downloads:List<SavedSong> = emptyList(),val engagements:Map<String,Engagement> = emptyMap(),val comments:List<JSONObject> = emptyList(),val sheet:String?=null,val selected:Song?=null,val artistSongs:List<Song> = emptyList(),val dataSaver:Boolean=false,val continuous:Boolean=true,val hasMore:Boolean=false,val playerReady:Boolean=false,val popular:List<Song> = emptyList(),val featuredArtists:List<JSONObject> = emptyList(),val busy:Boolean=false,val loginBusy:Boolean=false,val loginError:String?=null,
    val authMessage:String?=null,val accountLink:ListenerLink.Account?=null,val accountSecurity:JSONObject?=null,val sharedSongId:String?=null
)
class ListeningViewModel(app:Application):AndroidViewModel(app) {
    val graph=app.graph
    private val pendingSong=PendingListenerSong(graph.secure)
    private var sharedPlayRequested=false
    private var sharedJob:Job?=null
    private var sharedRevision=0
    private val mutable=MutableStateFlow(ListeningState(user=graph.session.user,preferences=graph.discovery.preferences.value,dataSaver=graph.secure.get("data-saver")=="true",continuous=graph.secure.get("continuous")!="false",sharedSongId=pendingSong.id()))
    val state=mutable.asStateFlow()
    private var downloadsLoading=false
    private var controller:MediaController?=null
    private val future=MediaController.Builder(app,SessionToken(app,ComponentName(app,MusicPlaybackService::class.java))).buildAsync()
    private var cursor:String?=null;private var loadingPage=false;private var queryVersion=0
    init {
        future.addListener({runCatching {controller=future.get();controller!!.addListener(object:Player.Listener {
            override fun onEvents(player:Player,events:Player.Events) {
                val items=(0 until player.mediaItemCount).map {player.getMediaItemAt(it)}.map {Song(it.mediaId,it.mediaMetadata.title?.toString().orEmpty(),it.mediaMetadata.artist?.toString().orEmpty(),it.mediaMetadata.extras?.getString("artistId").orEmpty(),it.mediaMetadata.extras?.getString("genre").orEmpty(),it.mediaMetadata.extras?.getString("description").orEmpty(),musicFamily=it.mediaMetadata.extras?.getString("musicFamily").orEmpty(),gospelCategories=it.mediaMetadata.extras?.getStringArrayList("gospelCategories").orEmpty(),publishedAt=it.mediaMetadata.extras?.getString("publishedAt").orEmpty())}
                update {it.copy(current=player.currentMediaItem?.mediaId,playing=player.isPlaying,buffering=player.playbackState==Player.STATE_BUFFERING,tracks=if(it.personalizedDiscovery)(items.map {song->graph.discovery.catalogue(song.id) ?: song}+it.recommendations+it.tracks).filter {song->it.preferences?.accepts(song)==true}.distinctBy {song->song.id} else (it.tracks+items).distinctBy {song->song.id})}
            }
            override fun onPlayerError(error:androidx.media3.common.PlaybackException) {message(if(playerOffline())"Reconnect to refresh the saved song licence, or retry the download." else "Playback was interrupted. Check your connection and press Play to retry.")}
        });graph.discovery.observe();update {it.copy(playerReady=true,current=controller?.currentMediaItem?.mediaId,playing=controller?.isPlaying==true)};resumeSharedSong() }.onFailure {message("The player could not start. Please reopen the app.")}},ContextCompat.getMainExecutor(app))
        viewModelScope.launch {graph.discovery.preferences.collect {p->update {it.copy(preferences=p)}}}
        viewModelScope.launch {graph.discovery.isLoading.collect {loading->update {it.copy(discoveryLoading=loading)}}}
        viewModelScope.launch {graph.discovery.songs.collect {songs->
            val p=controller;val queued=if(p!=null && state.value.personalizedDiscovery)(0 until p.mediaItemCount).map {p.getMediaItemAt(it).mediaId}.mapNotNull {id->graph.discovery.catalogue(id)?.takeIf {state.value.preferences?.accepts(it)==true}} else emptyList()
            update {it.copy(recommendations=songs,tracks=if(it.personalizedDiscovery)(queued+songs).distinctBy {song->song.id} else it.tracks)}
        }}
        refresh()
        restoreAuthentication()
        viewModelScope.launch {while(isActive){controller?.let {p->update {it.copy(position=p.currentPosition.coerceAtLeast(0),duration=p.duration.coerceAtLeast(0))}};if(state.value.tab==Destination.DOWNLOADS)loadDownloads();delay(1000)}}
    }
    private fun playerOffline()=controller?.currentMediaItem?.mediaMetadata?.extras?.getBoolean("offline")==true
    private fun update(f:(ListeningState)->ListeningState){mutable.value=f(mutable.value)}
    fun message(s:String?){update {it.copy(message=s)}}
    fun select(tab:Destination){update {it.copy(tab=tab)};if(tab==Destination.MUSIC || tab==Destination.HOME)library();if(tab==Destination.DOWNLOADS){loadDownloads();action {graph.offline.refresh();loadDownloads()}};if(tab==Destination.PROFILE)premium()}
    fun explore(value:Boolean){update {it.copy(explore=value)}}
    fun refresh(){loadCatalog(false);action {graph.discovery.refresh()};action {val popular=graph.api.discover(sort="popular");val editorial=graph.api.json("/api/platform/editorial");update {it.copy(popular=popular.songs,featuredSongs=editorial.songs("featured_tracks"),featuredArtists=editorial.optJSONArray("featured_artists")?.objects().orEmpty())}};if(graph.session.owner!=null){premium();library();loadDownloads()}}
    fun search(query:String,genre:String=""){update {it.copy(query=query.trim(),genre=genre)};loadCatalog(false)}
    fun nextPage(){if(!state.value.personalizedDiscovery && cursor!=null && !loadingPage)loadCatalog(true)}
    private fun loadCatalog(append:Boolean) {
        if(loadingPage && append)return
        val request=++queryVersion;loadingPage=true;update {it.copy(loading=!append)}
        viewModelScope.launch {try {
            val s=state.value;val page=graph.api.discover(s.query,s.genre,cursor=if(append)cursor else null)
            if(request!=queryVersion)return@launch
            cursor=page.cursor;if(!append)graph.secure.put("feed-page",JSONObject().put("cursor",page.cursor).put("query",s.query).put("genre",s.genre).toString());val tracks=(if(append)state.value.tracks+page.songs else page.songs).distinctBy {it.id};val results=(if(append)state.value.results+page.songs else page.songs).distinctBy {it.id}
            update {it.copy(tracks=if(it.personalizedDiscovery)it.tracks else tracks,results=results,releases=if(!append && s.query.isEmpty() && s.genre.isEmpty())page.songs else it.releases,genres=page.genres.filter(MusicTaxonomy::knownGenre),artists=page.artists,loading=false,hasMore=page.cursor!=null)}
            // Append without replacing the playing item or changing its position.
            if(append && !playerOffline() && !state.value.personalizedDiscovery)controller?.let {p-> val ids=(0 until p.mediaItemCount).map {p.getMediaItemAt(it).mediaId}.toSet();p.addMediaItems(page.songs.filterNot {it.id in ids}.map {it.item()})}
        } catch(e:Exception){if(request==queryVersion)update {it.copy(loading=false,message=error(e))}}finally{if(request==queryVersion)loadingPage=false}}
    }
    fun play(song:Song,queue:List<Song> =state.value.tracks,offline:Boolean=false,personalized:Boolean=false) {
        val p=controller ?: run {message("Connecting to the player. Please try again shortly.");return}
        if(pendingSong.id()?.let {it!=song.id}==true){pendingSong.clear();update {it.copy(sharedSongId=null)}}
        if(personalized)graph.discovery.personalizeQueue() else {graph.discovery.customQueue();update {it.copy(personalizedDiscovery=false)}}
        graph.secure.put("queue-feed",(!personalized && !offline && queue==state.value.tracks).toString())
        val items=(if(queue.any {it.id==song.id})queue else listOf(song)+queue).distinctBy {it.id}
        if(offline) {val owner=graph.session.owner ?: return;runCatching {val row=state.value.downloads.find {it.song.id==song.id} ?: error("Save this song first");graph.offline.verify(owner,row.licence!!)}.onFailure {message(it.message);return}}
        val existing=(0 until p.mediaItemCount).indexOfFirst {p.getMediaItemAt(it).mediaId==song.id}
        val sameQueue=(0 until p.mediaItemCount).map {p.getMediaItemAt(it).mediaId}==items.map {it.id}
        if(existing>=0 && playerOffline()==offline && sameQueue) {if(p.currentMediaItem?.mediaId!=song.id)p.seekToDefaultPosition(existing)} else p.setMediaItems(items.map {it.item(offline,graph.session.owner.orEmpty())},items.indexOfFirst {it.id==song.id},0)
        p.prepare();p.play();engagement(song)
    }
    fun open(song:Song,queue:List<Song> =state.value.tracks,offline:Boolean=false){update {it.copy(tab=Destination.DISCOVER,explore=false,personalizedDiscovery=false,tracks=(if(offline)queue else queue+it.tracks).distinctBy {s->s.id})};play(song,queue,offline)}
    fun playFeed(song:Song){play(song,offline=playerOffline(),personalized=state.value.personalizedDiscovery && !playerOffline())}
    fun editPreferences(){update {it.copy(editingPreferences=true,sheet=null)}}
    fun cancelPreferences(){update {it.copy(editingPreferences=false)}}
    fun choosePreferences(p:ListeningPreferences){graph.discovery.choose(p);update {it.copy(preferences=p,editingPreferences=false,personalizedDiscovery=true,tab=Destination.DISCOVER,explore=false,tracks=graph.discovery.songs.value,recommendations=graph.discovery.songs.value)};if(pendingSong.id()!=null){resumeSharedSong();return};if(graph.discovery.songs.value.isNotEmpty())play(graph.discovery.songs.value.first(),graph.discovery.songs.value,personalized=true) else action {graph.discovery.refresh()}}
    fun resetRecommendations(){graph.discovery.resetRecommendations();message("Recommendations reset on this device.")}
    fun showPersonalizedDiscovery(){update {it.copy(personalizedDiscovery=true,tab=Destination.DISCOVER,explore=false,tracks=it.recommendations)};if(state.value.recommendations.isNotEmpty())play(state.value.recommendations.first(),state.value.recommendations,personalized=true)}
    fun toggle(){controller?.let {if(it.isPlaying)it.pause() else {if(it.playbackState==Player.STATE_IDLE)it.prepare();it.play()}}}
    fun next(){controller?.seekToNextMediaItem()}
    fun previous(){controller?.seekToPrevious()}
    fun seek(fraction:Float){controller?.let {if(it.duration>0)it.seekTo((it.duration*fraction).toLong())}}
    fun engagement(song:Song){val owner=graph.session.owner;action {val value=graph.api.engagement(song);if(graph.session.owner!=owner)return@action;if(owner!=null)graph.discovery.liked(song.id,value.liked);update {it.copy(engagements=it.engagements+(song.id to value))}}}
    fun like(song:Song){if(!signedIn())return;val owner=graph.session.owner;action {val liked=state.value.engagements[song.id]?.liked==true;graph.api.json("/api/listener/song-like",JSONObject().put("trackId",song.id).put("liked",!liked));if(graph.session.owner!=owner)return@action;graph.discovery.liked(song.id,!liked);engagement(song)}}
    fun follow(song:Song){if(!signedIn())return;action {val followed=state.value.engagements[song.id]?.following==true;graph.api.json("/api/listener/favorites",JSONObject().put("artistId",song.artistId).put("action",if(followed)"remove" else "add"));val value=graph.api.engagement(song);val ids=state.value.tracks.filter {it.artistId==song.artistId}.map {it.id}.toSet();update {it.copy(engagements=it.engagements.mapValues {entry->if(entry.key in ids)entry.value.copy(following=value.following) else entry.value}+(song.id to value))}}}
    fun show(sheet:String,song:Song?=null){update {it.copy(sheet=sheet,selected=song,comments=emptyList(),loginError=null,authMessage=null,accountLink=if(sheet in setOf("reset","verify"))it.accountLink else null)};if(sheet=="comments" && song!=null)action {val x=graph.api.json("/api/listener/comments?trackId=${song.id}");update {it.copy(comments=x.getJSONArray("comments").objects())}};if(sheet=="artist" && song!=null)action {val x=graph.api.json("/api/music/artist?id=${song.artistId}");update {it.copy(artistSongs=x.songs())}};if(sheet=="premium")premium();if(sheet=="security")security()}
    fun collection(title:String,songs:List<Song>){update {it.copy(sheet="collection",collectionTitle=title,artistSongs=songs)}}
    fun dismiss(){update {it.copy(sheet=null)}}
    fun comment(song:Song,text:String){if(!signedIn())return;val owner=graph.session.owner;action {val x=graph.api.json("/api/listener/comments",JSONObject().put("trackId",song.id).put("comment",text));if(graph.session.owner!=owner)return@action;if(!x.optBoolean("held"))graph.discovery.commented(song.id);message(x.optString("message"));show("comments",song);engagement(song)}}
    fun reportComment(id:String){if(!signedIn())return;action {graph.api.json("/api/listener/comment-report",JSONObject().put("commentId",id).put("reason","Please review this comment"));message("Comment sent for review.")}}
    fun artist(id:String){action {val x=graph.api.json("/api/music/artist?id=$id");val songs=x.songs();update {it.copy(sheet="artist",artistSongs=songs,selected=songs.firstOrNull())}}}
    fun refreshDownloads(){action {graph.offline.refresh();loadDownloads();message("Listening licences refreshed.")}}
    fun choosePlaylist(song:Song){if(!signedIn())return;library();show("save",song)}
    fun dataSaver(value:Boolean){graph.secure.put("data-saver",value.toString());update {it.copy(dataSaver=value)}}
    fun continuous(value:Boolean){graph.secure.put("continuous",value.toString());controller?.repeatMode=if(value)Player.REPEAT_MODE_ALL else Player.REPEAT_MODE_OFF;update {it.copy(continuous=value)}}
    fun reportSong(song:Song,reason:String){action {graph.api.json("/api/music/tracks/${song.id}/report",JSONObject().put("reason",reason).put("details","Reported from the Android listening app"));message("Song sent for review.");dismiss()}}
    private fun authenticate(operation:suspend ()->Unit){
        if(state.value.loginBusy)return
        val guestPreferences=if(graph.session.owner==null)graph.discovery.preferences.value else null
        update {it.copy(loginBusy=true,loginError=null)}
        viewModelScope.launch {
            try {
                operation()
                graph.discovery.switchAccount()
                if(graph.discovery.preferences.value==null&&guestPreferences!=null)graph.discovery.choose(guestPreferences)
                update {it.copy(user=graph.session.user,accountSecurity=null,premium=null,likes=emptyList(),history=emptyList(),playlists=emptyList(),downloads=emptyList())}
                dismiss();refresh();security();resumeSharedSong()
            } catch(e:CancellationException){throw e}
            catch(e:Exception){update {it.copy(loginError=error(e))}}
            finally {update {it.copy(loginBusy=false)}}
        }
    }
    fun login(email:String,password:String,connectArtist:Boolean=false)=authenticate {graph.api.login(email,password,connectArtist)}
    fun register(name:String,email:String,password:String,confirmation:String,referral:String="")=authenticate {graph.api.register(name,email,password,confirmation,referral)}
    private fun accountAction(operation:suspend ()->JSONObject,onSuccess:(JSONObject)->Unit={result->update {it.copy(authMessage=result.optString("message"),loginError=null)}}){
        if(state.value.loginBusy)return
        update {it.copy(loginBusy=true,loginError=null,authMessage=null)}
        viewModelScope.launch {try{onSuccess(operation())}catch(e:CancellationException){throw e}catch(e:Exception){update {it.copy(loginError=error(e))}}finally{update {it.copy(loginBusy=false)}}}
    }
    fun recover(email:String)=accountAction({graph.api.requestRecovery(email)})
    fun verificationRequest()=accountAction({graph.api.requestVerification()})
    fun consumeLink(raw:String,newPassword:String="",confirmation:String=""){
        val link=if(raw.isBlank())state.value.accountLink else ListenerLinks.parse(raw) as? ListenerLink.Account
        val expected=if(state.value.sheet=="reset")"reset_password" else "verify_email"
        if(link==null||link.purpose!=expected){update {it.copy(loginError="Use the complete account link from your email.")};return}
        if(expected=="reset_password"&&newPassword!=confirmation){update {it.copy(loginError="Passwords do not match.")};return}
        accountAction({graph.api.consumeAccountLink(link,newPassword)}){result->
            if(link.purpose=="reset_password"){
                controller?.stop();graph.discovery.switchAccount();update {it.copy(user=null,accountSecurity=null,premium=null,downloads=emptyList(),likes=emptyList(),history=emptyList(),playlists=emptyList(),sheet="login",accountLink=null,authMessage=result.optString("message"))}
            }else{update {it.copy(accountLink=null,authMessage=result.optString("message"))};security()}
        }
    }
    fun security(){if(graph.session.owner!=null){val owner=graph.session.owner;viewModelScope.launch {runCatching {graph.api.security()}.onSuccess {result->if(graph.session.owner==owner)update {it.copy(accountSecurity=result)}}}}}
    private fun restoreAuthentication(){
        val cached=graph.session.owner
        if(cached==null&&!graph.session.hasListenerCookie())return
        viewModelScope.launch {
            try {val user=graph.api.restoreListener();if(cached!=graph.session.owner)graph.discovery.switchAccount();update {it.copy(user=user)};if(user==null&&cached!=null){controller?.stop();update {it.copy(sheet="login",accountSecurity=null,premium=null,downloads=emptyList(),likes=emptyList(),history=emptyList(),playlists=emptyList(),authMessage="Your session expired. Sign in to continue.")}}else if(user!=null){security();premium();library();loadDownloads()}}
            catch(e:CancellationException){throw e}catch(_:Exception){/* Network loss preserves the cached account and valid protected offline licences. */}
        }
    }
    fun logout(){controller?.stop();graph.session.owner?.let {WorkManager.getInstance(getApplication()).cancelAllWorkByTag("account:$it")};action {runCatching {graph.api.json("/api/listener/logout",JSONObject())};graph.session.clear();graph.discovery.switchAccount();update {it.copy(user=null,accountSecurity=null,premium=null,downloads=emptyList(),likes=emptyList(),history=emptyList(),playlists=emptyList())}}}
    fun premium(){val owner=graph.session.owner ?: return;action {val x=graph.api.json("/api/platform/premium/status");if(graph.session.owner!=owner)return@action;if(!x.optBoolean("active"))graph.offline.deny(owner);update {it.copy(premium=x)}}}
    fun library(){val owner=graph.session.owner;if(owner!=null)action {val x=graph.api.json("/api/platform/library");if(graph.session.owner!=owner)return@action;graph.discovery.verifiedLikes(x.songs("likes").map {it.id});update {it.copy(likes=x.songs("likes"),history=x.songs("history"),playlists=x.getJSONArray("playlists").objects())}}}
    fun createPlaylist(name:String){if(!signedIn())return;action {graph.api.json("/api/listener/playlists",JSONObject().put("name",name),LaeApi.key());library();message("Playlist created.")}}
    fun addToPlaylist(song:Song,id:String){val owner=graph.session.owner;action {graph.api.json("/api/listener/playlist/tracks",JSONObject().put("playlistId",id).put("trackId",song.id).put("action","add"));if(graph.session.owner!=owner)return@action;graph.discovery.saved(song.id,1);message("Song added to your playlist.");dismiss()}}
    fun playlist(id:String){action {val x=graph.api.json("/api/listener/playlist/tracks?playlistId=$id");update {it.copy(sheet="playlist",artistSongs=x.songs())}}}
    fun save(song:Song){if(!signedIn())return;action {graph.offline.enqueue(song);loadDownloads();message("Download queued. Open Downloads to follow its progress.")}}
    fun loadDownloads(){
        if(downloadsLoading)return
        downloadsLoading=true
        val owner=graph.session.owner
        viewModelScope.launch {
            try {
                val rows=withContext(Dispatchers.IO){owner?.let {graph.offline.downloads(it)}.orEmpty()}
                if(graph.session.owner==owner){graph.discovery.verifiedDownloads(rows.filter {it.status=="ready"}.map {it.song.id}.toSet());update {it.copy(downloads=rows)}}
            } catch(e:Exception){if(e is CancellationException)throw e;message("Could not refresh download progress. Please retry.")}
            finally {downloadsLoading=false}
        }
    }
    fun cancelDownload(song:Song){graph.session.owner?.let {graph.offline.cancel(it,song)};loadDownloads()}
    fun retryDownload(song:Song){graph.session.owner?.let {graph.offline.cancel(it,song)};save(song)}
    fun pauseDownload(song:Song){graph.session.owner?.let {graph.offline.pause(it,song)};loadDownloads()}
    fun deleteDownload(song:Song){graph.session.owner?.let {owner->if(playerOffline() && state.value.current==song.id)controller?.stop();graph.offline.delete(owner,song);graph.discovery.saved(song.id,2,false)};loadDownloads()}
    fun openLink(uri:android.net.Uri?){when(val link=ListenerLinks.parse(uri?.toString())){
        is ListenerLink.Song->{pendingSong.save(link.id);sharedPlayRequested=true;update {it.copy(sharedSongId=link.id)};resumeSharedSong()}
        is ListenerLink.Account->update {it.copy(sheet=if(link.purpose=="reset_password")"reset" else "verify",accountLink=link,loginError=null,authMessage=null)}
        null->Unit
    }}
    private fun resumeSharedSong(){
        val id=pendingSong.id() ?: return
        if(controller==null)return
        val revision=++sharedRevision;sharedJob?.cancel()
        sharedJob=viewModelScope.launch {try{
            val song=Song.from(graph.api.json("/api/music/track/$id").getJSONObject("track"));if(sharedRevision!=revision||pendingSong.id()!=id)return@launch
            graph.discovery.customQueue()
            update {it.copy(personalizedDiscovery=false,sharedSongId=id,tracks=(listOf(song)+it.tracks).distinctBy {s->s.id},tab=Destination.DISCOVER,explore=false)}
            val p=controller ?: return@launch
            if(sharedPlayRequested){sharedPlayRequested=false;play(song,listOf(song))}
            else if(p.currentMediaItem?.mediaId!=id){p.setMediaItems(listOf(song.item()));p.playWhenReady=false;p.prepare()}
        }catch(e:CancellationException){throw e}catch(e:Exception){if(e is ApiException&&e.status in setOf(404,410)){pendingSong.clear();update {it.copy(sharedSongId=null)}};message(error(e))}}
    }
    private fun signedIn():Boolean {if(graph.session.owner!=null)return true;show("login");return false}
    private fun error(e:Exception)=if(e is ApiException)e.message ?: "Please try again." else if(e is IllegalArgumentException || e is IllegalStateException)e.message ?: "Please try again." else "Could not connect. Check your internet and try again."
    private fun action(block:suspend ()->Unit){viewModelScope.launch {update {it.copy(busy=true)};try {block()}catch(e:Exception){if(e !is CancellationException)message(error(e))}finally {update {it.copy(busy=false)}}}}
    override fun onCleared(){MediaController.releaseFuture(future);super.onCleared()}
}
