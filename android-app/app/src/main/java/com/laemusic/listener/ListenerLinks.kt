package com.laemusic.listener

import java.net.URI
import java.net.URLDecoder

sealed interface ListenerLink {
    data class Song(val id:String):ListenerLink
    class Account(val purpose:String,val token:String,val role:String):ListenerLink {
        override fun toString()="Account(purpose=$purpose, role=$role, token=[redacted])"
    }
}
/** Accept only our HTTPS destinations. Account tokens stay in the fragment and POST body. */
object ListenerLinks {
    fun parse(value:String?):ListenerLink?=runCatching {
        val uri=URI(value ?: return null)
        if(uri.scheme?.lowercase()!="https" || uri.host?.lowercase() !in setOf("lae-music.com","lae-music.onrender.com") || uri.userInfo!=null || uri.port !in setOf(-1,443))return null
        fun parameters(raw:String?):Map<String,String> {
            val pairs=raw.orEmpty().split('&').filter {it.isNotBlank()}.map {part->val fields=part.split('=',limit=2);URLDecoder.decode(fields[0],"UTF-8") to URLDecoder.decode(fields.getOrElse(1){""},"UTF-8")}
            require(pairs.map {it.first}.distinct().size==pairs.size)
            return pairs.toMap()
        }
        when(uri.path.trimEnd('/')) {
            "/discover","/listen"->{val q=parameters(uri.rawQuery);if(q["track"]!=null&&q["play"]!=null&&q["track"]!=q["play"])return null;val id=q["track"] ?: q["play"] ?: return null;if(!Regex("[1-9][0-9]{0,15}").matches(id))return null;ListenerLink.Song(id)}
            "/recover","/verify-email"->{val p=parameters(uri.rawFragment);val token=p["token"] ?: return null;val role=p["role"] ?: return null;if(!Regex("[a-f0-9]{64}").matches(token)||role !in setOf("listener","artist"))return null;ListenerLink.Account(if(uri.path.trimEnd('/')=="/recover")"reset_password" else "verify_email",token,role)}
            else->null
        }
    }.getOrNull()
}

/** Public song IDs only, in the existing encrypted store. No password or email token is persisted. */
class PendingListenerSong(private val store:PrivateValues,private val now:()->Long=System::currentTimeMillis) {
    fun save(id:String){require(Regex("[1-9][0-9]{0,15}").matches(id));store.put("pending-listener-song","$id:${now()}")}
    fun id():String? {
        val parts=store.get("pending-listener-song")?.split(':') ?: return null
        val time=parts.getOrNull(1)?.toLongOrNull()
        if(parts.size!=2||!Regex("[1-9][0-9]{0,15}").matches(parts[0])||time==null||time>now()+300000||now()-time>7*86400000L){clear();return null}
        return parts[0]
    }
    fun clear()=store.put("pending-listener-song",null)
}
