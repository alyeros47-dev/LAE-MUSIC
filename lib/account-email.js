'use strict';
const crypto=require('node:crypto');
const {fail}=require('./transactions');
const manifest=require('../config/account-email.json');
function encryptionKey(value){return typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)?Buffer.from(value,'hex'):null;}
function seal(payload,key,context){const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(Buffer.from(context));const bytes=Buffer.concat([cipher.update(JSON.stringify(payload),'utf8'),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),bytes]).toString('base64');}
function unseal(value,key,context){const bytes=Buffer.from(value,'base64');if(bytes.length<29||bytes.length>10000)throw Error('Invalid account email envelope');const decipher=crypto.createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));decipher.setAAD(Buffer.from(context));decipher.setAuthTag(bytes.subarray(12,28));return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString('utf8'));}
function emailConfiguration(env=process.env,config=manifest){
 const enabled=env.ACCOUNT_EMAIL_ENABLED===undefined?config.enabled===true:env.ACCOUNT_EMAIL_ENABLED==='true';
 return {...config,enabled,provider:env.ACCOUNT_EMAIL_PROVIDER||config.provider||(enabled?'smtp':null),public_origin:env.ACCOUNT_EMAIL_ORIGIN||config.public_origin,smtp_host:env.SMTP_HOST||config.smtp_host,smtp_port:env.SMTP_PORT||config.smtp_port,sender:env.SMTP_FROM||config.sender};
}
function emailRuntime({env=process.env,config=manifest,createTransport}={}){
 config=emailConfiguration(env,config);
 const closed={enabled:()=>false,send:async()=>{throw fail(503,'Account email delivery is unavailable.');}};
 if(config.enabled!==true||config.provider!=='smtp'||!['staging','production'].includes(env.NODE_ENV)||!encryptionKey(env.ACCOUNT_EMAIL_KEY)||!env.SMTP_USER||!env.SMTP_PASSWORD||!['465','587'].includes(String(config.smtp_port))||!/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(config.smtp_host||'')||!/^\S+@[^\s@<>]+\.[^\s@<>]+$/.test(config.sender||''))return closed;
 let origin;try{const u=new URL(config.public_origin);if(u.protocol!=='https:'||u.username||u.password||u.port||u.pathname!=='/'||u.hash||u.search)return closed;origin=u.origin;}catch{return closed;}
 const make=createTransport||require('nodemailer').createTransport;
 const transport=make({host:config.smtp_host,port:Number(config.smtp_port),secure:Number(config.smtp_port)===465,requireTLS:true,tls:{rejectUnauthorized:true,minVersion:'TLSv1.2'},auth:{user:env.SMTP_USER,pass:env.SMTP_PASSWORD},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,disableFileAccess:true,disableUrlAccess:true,logger:false,debug:false,pool:false,maxRecipients:1});
 return {enabled:()=>true,origin,async send(message){if(!/^\S+@[^\s@<>]+\.[^\s@<>]+$/.test(message.email||''))throw fail(400,'Invalid account email.');const reset=message.purpose==='reset_password',deletion=message.purpose==='delete_account',u=new URL(message.url);if(u.origin!==origin||u.pathname!==(reset?'/recover':deletion?'/delete-account':'/verify-email'))throw fail(400,'Invalid account email link.');const info=await transport.sendMail({from:{name:'LAE-MUSIC',address:config.sender},to:{address:message.email},subject:reset?'Reset your LAE-MUSIC password':deletion?'Confirm deletion of your LAE-MUSIC account':'Verify your LAE-MUSIC email',text:(reset?'You requested a new password.':deletion?'You requested deletion of your LAE-MUSIC account and associated personal data. Open the link to review the affected roles and confirm. Nothing is deleted just by opening the link.':'Confirm this email address for your account.')+'\nAccount: '+(message.role==='artist'?'Artist & partner':'Listener')+'\n\n'+message.url+'\n\nThis link expires in 30 minutes and works once. If you did not request it, you can ignore this message.',disableFileAccess:true,disableUrlAccess:true});if(!Array.isArray(info.accepted)||!info.accepted.some(value=>String(value).toLowerCase()===message.email.toLowerCase()))throw fail(503,'Email acceptance was not confirmed.');}};
}
module.exports={emailConfiguration,emailRuntime,encryptionKey,seal,unseal};
