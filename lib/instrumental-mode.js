'use strict';
const {fail}=require('./transactions');
const MAX_DESCRIPTION=350;
const DIRECTION='Christian/Gospel instrumental. No vocals. ';
// Sonic description mode has a 400-character provider limit. Keep space for
// the platform's Gospel/no-vocals direction; never silently cut the brief.
function prepare(body){
 if(body.generationMode===undefined||body.generationMode==='vocals')return null;
 if(body.generationMode!=='instrumental')throw fail(400,'Choose Song with Vocals or Beat / Instrumental.');
 const title=String(body.title||'').trim(),style=String(body.style||'').trim();
 if(title.length<2||title.length>80)throw fail(400,'Enter a music title of 2–80 characters.');
 if(style.length<12||style.length>MAX_DESCRIPTION)throw fail(400,'Describe your beat or instrumental in 12–350 characters.');
 if(body.rightsConfirmed!==true)throw fail(400,'Confirm your rights and music-generation allowance before generating.');
 require('./studio-launch').assertStyle(body.musicDnaStyle);
 return {title,style};
}
function providerRequest({title,style,duration}){
 const description=DIRECTION+style;
 if(description.length>400)throw fail(400,'Shorten your instrumental description before generating.');
 return {task_type:'create_music',custom_mode:false,mv:'sonic-v6',title,make_instrumental:true,gpt_description_prompt:description,duration};
}
module.exports={MAX_DESCRIPTION,DIRECTION,prepare,providerRequest};
