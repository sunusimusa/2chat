(() => {
"use strict";
const $=id=>document.getElementById(id), token=localStorage.getItem("token"), username=new URLSearchParams(location.search).get("username");
const t=(key,fallback)=>window.TwoChatI18n?.t(key,fallback)||fallback;
let activeTab="invitations", networkData={invitations:[],connections:[]};
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function headers(json=false){if(!token){location.href="/login.html";throw new Error(t("common.loginRequired","Please log in."));}return {...(json?{"Content-Type":"application/json"}:{}),Authorization:"Bearer "+token};}
async function api(path,options={}){const r=await fetch("/api/intent-network/connections"+path,{...options,headers:headers(Boolean(options.body))});const d=await r.json().catch(()=>({}));if(!r.ok||d.success===false)throw new Error(d.message||t("common.requestFailed","Request failed."));return d;}
let timer;function toast(msg){$("profileToast").textContent=msg;$("profileToast").classList.add("show");clearTimeout(timer);timer=setTimeout(()=>$("profileToast").classList.remove("show"),2600);}
function actionMarkup(status,id){
 if(status==="self")return "";
 if(status==="connected")return '<a class="primary" href="/chat.html?user='+encodeURIComponent(username)+'">'+esc(t("intent.ui.message","Message"))+'</a><button class="secondary" data-action="remove">'+esc(t("intent.ui.removeConnection","Remove connection"))+'</button>';
 if(status==="pending_sent")return '<button class="secondary" disabled>'+esc(t("intent.ui.invitationPending","Invitation pending"))+'</button>';
 if(status==="pending_received")return '<button class="primary" data-action="accept" data-id="'+esc(id)+'">'+esc(t("intent.ui.acceptInvitation","Accept invitation"))+'</button><button class="secondary" data-action="decline" data-id="'+esc(id)+'">'+esc(t("intent.ui.ignore","Ignore"))+'</button>';
 return '<button class="primary" data-action="connect">'+esc(t("intent.ui.connect","Connect"))+'</button>';
}
async function loadProfile(){
 if(!username){$("profileStatus").textContent=t("intent.ui.profileNotSelected","No member selected.");return;}
 try{
  const d=await api("/members/"+encodeURIComponent(username)),m=d.member;
  $("profileCard").hidden=false;$("profileStatus").hidden=true;
  $("memberCover").src=m.cover||"/images/default-cover.jpg";$("memberAvatar").src=m.avatar||"/images/default.png";
  $("memberName").textContent=[m.firstName,m.lastName].filter(Boolean).join(" ")||m.username;
  $("memberUsername").textContent="@"+m.username;$("memberBio").textContent=m.bio||t("intent.ui.memberOn2Chat","Member on 2Chat.");
  $("connectionCount").textContent=d.connections;$("memberActions").innerHTML=actionMarkup(d.relation.status,d.relation.requestId);
 }catch(e){$("profileStatus").textContent=e.message||t("intent.ui.profileLoadError","Unable to load this member profile.");}
}
async function loadNetwork(){try{networkData=await api("/me");$("networkPanel").hidden=false;renderNetwork();}catch(e){toast(e.message);}}
function renderNetwork(){
 document.querySelectorAll("[data-tab]").forEach(b=>b.classList.toggle("active",b.dataset.tab===activeTab));
 const list=networkData[activeTab]||[];
 if(!list.length){$("networkList").innerHTML='<div class="empty">'+esc(t(activeTab==="invitations"?"intent.ui.noInvitations":"intent.ui.noConnections",activeTab==="invitations"?"No connection invitations yet.":"You have no connections yet."))+'</div>';return;}
 $("networkList").innerHTML=list.map(x=>{
  const m=x.member||{},incoming=x.direction==="incoming",url="/intent-network-profile.html?username="+encodeURIComponent(m.username||"");
  const direction=x.direction?(incoming?t("intent.ui.invitationReceived","Invitation received"):t("intent.ui.invitationSent","Invitation sent")):"";
  const actions=incoming?'<button data-action="accept" data-id="'+esc(x.id)+'">'+esc(t("intent.ui.accept","Accept"))+'</button><button data-action="decline" data-id="'+esc(x.id)+'">'+esc(t("intent.ui.ignore","Ignore"))+'</button>':!x.direction?'<a class="primary" href="/chat.html?user='+encodeURIComponent(m.username||"")+'">'+esc(t("intent.ui.message","Message"))+'</a><button data-action="remove" data-username="'+esc(m.username||"")+'">'+esc(t("intent.ui.removeConnection","Remove"))+'</button>':"";
  return '<article class="network-person"><a class="person-avatar-link" href="'+url+'"><img src="'+esc(m.avatar||"/images/default.png")+'" alt=""></a><div><a href="'+url+'">'+esc([m.firstName,m.lastName].filter(Boolean).join(" ")||m.username)+'</a><p>@'+esc(m.username||"")+(direction?" · "+esc(direction):"")+'</p></div><div class="person-actions">'+actions+'</div></article>';
 }).join("");
}
document.addEventListener("click",async e=>{
 const tab=e.target.closest("[data-tab]");if(tab){activeTab=tab.dataset.tab;renderNetwork();return;}
 const b=e.target.closest("button[data-action]");if(!b)return;b.disabled=true;
 try{
  const action=b.dataset.action;
  if(action==="connect"){await api("/members/"+encodeURIComponent(username)+"/connect",{method:"POST",body:"{}"});toast(t("intent.ui.requestSent","Connection invitation sent."));}
  if(action==="accept"||action==="decline"){await api("/invitations/"+encodeURIComponent(b.dataset.id),{method:"PATCH",body:JSON.stringify({status:action==="accept"?"accepted":"declined"})});toast(action==="accept"?t("intent.ui.connectedNow","You are now connected."):t("intent.ui.invitationIgnored","Invitation ignored."));}
  if(action==="remove"){if(!confirm(t("intent.ui.confirmRemoveConnection","Remove this connection?")))return;await api("/members/"+encodeURIComponent(b.dataset.username||username)+"/connection",{method:"DELETE"});toast(t("intent.ui.connectionRemoved","Connection removed."));}
  await loadProfile();await loadNetwork();
 }catch(err){toast(err.message);}finally{b.disabled=false;}
});
window.addEventListener("2chat:languagechange",()=>{renderNetwork();loadProfile();});
async function boot(){try{await window.TwoChatI18n?.initialize?.();}catch(error){console.warn("Intent Network profile language initialization failed:",error);}if(username)loadProfile();else $("profileStatus").textContent=t("intent.ui.profileNotSelected","No member selected.");if(token&&!username)loadNetwork();}
boot();
})();