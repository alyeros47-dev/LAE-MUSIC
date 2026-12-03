let deletionToken=null;
function captureDeletionLink(){
 if(location.pathname!=='/delete-account')return;
 const parameters=new URLSearchParams(location.hash.slice(1));if(parameters.get('token'))deletionToken=parameters.get('token');
 if(location.hash)history.replaceState({},'',location.pathname+location.search);
}
captureDeletionLink();
export async function mountDeletion(view,api){
 captureDeletionLink();
 const request=document.getElementById('deletion-request'),confirmation=document.getElementById('deletion-confirm'),message=document.getElementById('deletion-status');if(!request||!message)return;
 async function submit(form,work){const button=form.querySelector('button');button.disabled=true;message.textContent='Please wait…';try{await work();}catch(error){message.textContent=error.message;}finally{button.disabled=false;}}
 request.onsubmit=event=>{event.preventDefault();void submit(request,async()=>{const result=await api('/api/platform/account-deletion/request','POST',{email:new FormData(request).get('email')});message.textContent=result.message;});};
 if(deletionToken){
  request.hidden=true;message.textContent='Checking your confirmation link…';
  try{const result=await api('/api/platform/account-deletion/preview','POST',{token:deletionToken});if(view.active&&!view.active())return;
   document.getElementById('deletion-roles').textContent='This deletes your '+result.roles.map(x=>x==='artist'?'artist and partner profile':'listener profile').join(' and ')+'.';confirmation.hidden=false;message.textContent='Review the information below, then confirm only if you requested deletion.';
  }catch(error){message.textContent=error.message;request.hidden=false;deletionToken=null;}
 }
 confirmation.onsubmit=event=>{event.preventDefault();void submit(confirmation,async()=>{
  const result=await api('/api/platform/account-deletion/confirm','POST',{token:deletionToken,confirm:document.getElementById('deletion-accept').checked});
  deletionToken=null;confirmation.hidden=true;message.textContent=result.message+' Request reference: '+result.reference;
  document.dispatchEvent(new CustomEvent('lae-account-deleted',{detail:{roles:result.roles,members:result.members}}));
 });};
}
