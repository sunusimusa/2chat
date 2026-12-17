(() => {
"use strict";
const API="/api/intent-network", $=id=>document.getElementById(id);
const state={cards:[],matchesByCard:{}};
function authHeaders(json=false){const token=localStorage.getItem("token");if(!token){location.href="/login.html";throw new Error("Please log in.");}return {...(json?{"Content-Type":"application/json"}:{}),Authorization:"Bearer "+token};}
async function api(path,options={}){const res=await fetch((path.startsWith("/api/")?path:API+path),{...options,headers:authHeaders(Boolean(options.body))});const data=await res.json().catch(()=>({}));if(res.status===401){location.href="/login.html";}if(!res.ok||data.success===false)throw new Error(data.message||"Request failed.");return data;}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function safeAvatarUrl(value){const raw=String(value??"").trim();if(!raw)return "/images/default.png";if(raw.startsWith("/")&&!raw.startsWith("//"))return raw;try{const url=new URL(raw,window.location.origin);if(url.protocol==="https:"||url.protocol==="http:")return url.href;}catch{}return "/images/default.png";}
let toastTimer;function toast(msg){$("toast").textContent=msg;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),2600);}
function categoryLabel(v){return ({technology:"Technology",business:"Business",education:"Education",career:"Career",creator:"Creator",health:"Health",personal_growth:"Personal growth",other:"Other"})[v]||v;}
async function loadCards(){const data=await api("/cards");state.cards=data.cards||[];renderCards();}
function renderCards(){$("myCards").innerHTML=state.cards.length?state.cards.map(c=>`<article class="intent-item"><div class="item-top"><strong>${esc(c.headline)}</strong><span class="chip">${esc(c.status==="paused"?"Paused":"Active")}</span></div><p>${esc(c.need)}</p>${c.offer?`<p class="muted"><b>What I can offer:</b> ${esc(c.offer)}</p>`:""}<span class="chip">${esc(categoryLabel(c.category))}</span><span class="chip">${esc(c.visibility)}</span>${c.region?`<span class="chip">${esc(c.region)}</span>`:""}<span class="chip">${esc(c.availability||"not_specified")}</span>${c.expiresAt?`<span class="chip">Expires ${esc(new Date(c.expiresAt).toLocaleDateString())}</span>`:""}<div class="actions"><button data-action="matches" data-id="${esc(c._id)}">Find matching people</button><button data-action="edit" data-id="${esc(c._id)}">Edit</button><button data-action="pause" data-id="${esc(c._id)}" data-status="${c.status}">${c.status==="paused"?"Resume":"Pause"}</button><button class="danger" data-action="delete" data-id="${esc(c._id)}">Delete</button></div><div class="matches" id="matches-${esc(c._id)}">${state.matchesByCard[c._id]||""}</div></article>`).join(""):'<div class="empty">You do not have an Intent Card yet. Create your first one above.</div>'; }
function renderMatches(items){if(!items.length)return '<p class="muted">No meaningful matches found yet.</p>';return items.map(m=>`<article class="match-item"><a class="network-member-link" href="/intent-network-profile.html?username=${encodeURIComponent(m.member.username)}"><img class="network-member-avatar" src="${esc(m.member.avatar||"/images/default.png")}" alt=""><strong>${esc(m.member.username)}</strong></a><p class="muted">${esc(m.card.headline)}</p><p>${esc(m.card.offer||m.card.need)}</p><span class="chip">${esc(categoryLabel(m.card.category))}</span><p class="reason">${esc((m.reasons||[]).join(" · "))}</p><button class="primary small" data-action="connect" data-card="${esc(m.card.id)}">Send connection request</button></article>`).join("");}
async function discover(id){const box=$("matches-"+id);box.innerHTML='<div class="empty">Finding people who may be a good match…</div>';try{const data=await api("/cards/"+encodeURIComponent(id)+"/matches");box.innerHTML=renderMatches(data.matches||[]);}catch(e){box.innerHTML='<p class="error">'+esc(e.message)+'</p>';}}
async function loadRequests(){const data=await api("/requests");const list=data.requests||[];$("requests").innerHTML=list.length?list.map(r=>{const incoming=Boolean(r.isIncoming);const member=incoming?r.requester:r.recipient;const memberName=member?.username||"Member";return `<article class="request-item"><div class="request-person"><img class="request-avatar" src="${esc(safeAvatarUrl(member?.avatar))}" alt="Profile photo of ${esc(memberName)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='/images/default.png'"><span class="request-name-stack"><strong>${esc(r.requester?.username||"Member")}</strong>${r.requesterIsVerified?'<span class="request-verified-badge" title="Verified Expert" aria-label="Verified Expert">✓ Verified</span>':""}</span><span class="request-name-arrow" aria-hidden="true">→</span><span class="request-name-stack"><strong>${esc(r.recipient?.username||"Member")}</strong>${r.recipientIsVerified?'<span class="request-verified-badge" title="Verified Expert" aria-label="Verified Expert">✓ Verified</span>':""}</span></div><p class="muted">${esc(r.intentCard?.headline||"Intent Card")} · ${esc(r.status)}</p>${r.message?`<p>${esc(r.message)}</p>`:""}${r.status==="pending"&&incoming?`<div class="actions"><button data-action="respond" data-id="${esc(r._id)}" data-status="accepted">Accept</button><button class="danger" data-action="respond" data-id="${esc(r._id)}" data-status="declined">Decline</button></div>`:""}${r.status==="pending"&&!incoming?`<div class="actions"><button class="danger" data-action="cancel" data-id="${esc(r._id)}">Cancel request</button></div>`:""}</article>`;}).join(""):'<div class="empty">No connection requests yet.</div>';}
function resetIntentEditor(){ $("intentForm").reset(); $("editingIntentId").value=""; $("createButton").innerHTML="Create Intent Card <span>→</span>"; $("cancelIntentEdit").hidden=true; $("formError").textContent=""; }
function startIntentEdit(id){const card=state.cards.find(item=>String(item._id)===String(id));if(!card)return; $("editingIntentId").value=String(card._id);$("headline").value=card.headline||"";$("need").value=card.need||"";$("offer").value=card.offer||"";$("category").value=card.category||"technology";$("mode").value=card.collaborationMode||"learn_together";$("languages").value=(card.languages||["en"])[0]||"en";$("visibility").value=card.visibility||"private";$("intentRegion").value=card.region||"";$("intentAvailability").value=card.availability||"not_specified";$("intentExpiry").value=card.expiresAt?new Date(card.expiresAt).toISOString().slice(0,10):"";$("createButton").textContent="Save Intent Card changes";$("cancelIntentEdit").hidden=false;$("formError").textContent="";$("createIntentSection").scrollIntoView({behavior:"smooth",block:"start"});}
$("cancelIntentEdit").addEventListener("click",resetIntentEditor);
$("intentForm").addEventListener("submit",async e=>{e.preventDefault();$("formError").textContent="";const b=$("createButton"),editingId=$("editingIntentId").value;b.disabled=true;const payload={headline:$("headline").value,need:$("need").value,offer:$("offer").value,category:$("category").value,collaborationMode:$("mode").value,languages:[$("languages").value],visibility:$("visibility").value,region:$("intentRegion").value,availability:$("intentAvailability").value,expiresAt:$("intentExpiry").value||null};try{await api(editingId?"/cards/"+encodeURIComponent(editingId):"/cards",{method:editingId?"PATCH":"POST",body:JSON.stringify(payload)});resetIntentEditor();toast(editingId?"Intent Card updated.":"Your Intent Card has been created.");await loadCards();}catch(err){$("formError").textContent=err.message;}finally{b.disabled=false;}});
document.addEventListener("click",async e=>{const b=e.target.closest("button[data-action]");if(!b)return;const action=b.dataset.action,id=b.dataset.id;b.disabled=true;try{if(action==="matches")await discover(id);if(action==="edit"){startIntentEdit(id);return;}if(action==="pause"){await api("/cards/"+encodeURIComponent(id),{method:"PATCH",body:JSON.stringify({status:b.dataset.status==="paused"?"active":"paused"})});await loadCards();toast("Intent Card updated.");}if(action==="delete"){if(!confirm("Are you sure you want to delete this Intent Card?"))return;await api("/cards/"+encodeURIComponent(id),{method:"DELETE"});await loadCards();toast("Intent Card deleted.");}if(action==="connect"){await api("/cards/"+encodeURIComponent(b.dataset.card)+"/requests",{method:"POST",body:JSON.stringify({message:"Hello, I saw your Intent Card and would like to discuss how we could help each other."})});toast("Connection request sent.");b.textContent="Sent";await loadRequests();}if(action==="cancel"){await api("/requests/"+encodeURIComponent(id)+"/cancel",{method:"PATCH"});await loadRequests();toast("Connection request cancelled.");}if(action==="respond"){await api("/requests/"+encodeURIComponent(id)+"/respond",{method:"PATCH",body:JSON.stringify({status:b.dataset.status})});await loadRequests();toast("Request updated.");}}catch(err){toast(err.message);}finally{b.disabled=false;}});
$("refreshButton").addEventListener("click",()=>loadCards().catch(e=>toast(e.message)));$("requestsRefresh").addEventListener("click",()=>loadRequests().catch(e=>toast(e.message)));

async function loadExpertProfile(){
  const data=await api("/api/experts/me").catch(async error=>{throw error;});
  const p=data.profile;if(!p){$("expertToggle").hidden=true;$("expertVerifySubmit").disabled=true;$("expertVerifyStatus").textContent="Save your Expert Profile before requesting verification.";return;}
  $("expertVerifySubmit").disabled=p.verificationStatus==="pending"||p.verificationStatus==="verified";$("expertVerifyStatus").textContent=p.verificationStatus==="pending"?"Your request is awaiting admin review.":p.verificationStatus==="verified"?"Your Expert Profile is verified.":p.verificationStatus==="rejected"?"Your last request was rejected. You may submit a new request with updated evidence.":"Your profile is not verified yet.";
  $("expertTitle").value=p.title||"";$("expertCategory").value=p.category||"technology";
  $("expertLevel").value=p.experienceLevel||"beginner";$("expertSkills").value=(p.skills||[]).join(", ");
  $("expertDescription").value=p.description||"";$("expertYears").value=p.experienceYears??0;
  $("expertTeaching").value=(p.teachingLevels||["beginner"])[0];$("expertLanguages").value=(p.languages||["en"])[0];
  $("expertAvailability").value=p.availability||"not_specified";$("expertServiceMode").value=p.serviceMode||"free";
  $("expertCurrency").value=p.priceCurrency||"NGN";$("expertPrice").value=p.priceAmount??"";
  const toggle=$("expertToggle");toggle.hidden=false;toggle.dataset.status=p.status;toggle.textContent=p.status==="paused"?"Resume Expert Profile":"Pause Expert Profile";
}
function renderExperts(items){
  if(!items.length)return '<div class="empty">No active expert profiles found yet. Be the first to share your expertise.</div>';
  return items.map(x=>`<article class="expert-item"><div class="item-top"><a class="network-member-link" href="/intent-network-profile.html?username=${encodeURIComponent(x.member.username)}"><img class="network-member-avatar" src="${esc(x.member.avatar||"/images/default.png")}" alt=""><strong>${esc(x.member.username)}</strong>${x.verificationStatus==="verified"?'<span class="expert-verified-badge" title="Verified Expert" aria-label="Verified Expert"><span aria-hidden="true">✓</span> Verified</span>':""}</a></div><h3>${esc(x.title)}</h3><p class="muted">${esc(categoryLabel(x.category))} · ${esc(x.experienceLevel)} · ${esc(x.experienceYears)} years</p>${x.matchReason?`<p class="reason">${esc(x.matchReason)}</p>`:""}<p>${esc(x.description)}</p><p><b>Skills:</b> ${esc((x.skills||[]).join(", "))}</p><p class="muted">Languages: ${esc((x.languages||[]).join(", ")||"Not specified")} · Teaching: ${esc((x.teachingLevels||[]).join(", "))}</p><span class="chip">${esc(x.serviceMode==="both"?"Free and paid":x.serviceMode)}</span>${x.priceAmount?'<span class="chip">From '+esc(x.priceAmount)+' '+esc(x.priceCurrency)+'</span>':""}<p class="muted">Availability: ${esc(x.availability)}</p>${(x.serviceMode==="free"||x.serviceMode==="both"||x.verificationStatus==="verified")?`<button class="primary small" data-action="book-expert" data-profile="${esc(x.id)}" data-title="${esc(x.title)}" data-mode="${esc(x.serviceMode)}" data-verified="${x.verificationStatus==="verified"?"true":"false"}" data-price="${esc(x.priceAmount||"")}" data-currency="${esc(x.priceCurrency||"NGN")}">Book a session</button>`:"<p class=\"muted\">Paid bookings unlock after 2Chat verification.</p>"}</article>`).join("");
}
async function loadExpertBookings(){
  const box=$("expertBookingsList");if(!box)return;
  try{
    const data=await api("/api/expert-bookings/me");
    const items=data.bookings||[];
    if(!items.length){box.innerHTML='<div class="empty">No expert bookings yet. Choose an expert above to request a session.</div>';return;}
    box.innerHTML=items.map(b=>{
      const isExpert=b.viewerRole==="expert";
      const actions=[];
      if(b.status==="requested"&&isExpert){actions.push('<button class="primary small" data-booking-action="accept" data-id="'+esc(b.id)+'">Accept</button>','<button class="secondary small" data-booking-action="decline" data-id="'+esc(b.id)+'">Decline</button>');}
      if(b.status==="payment_pending"&&!isExpert)actions.push('<button class="primary small" data-booking-action="pay" data-id="'+esc(b.id)+'">Pay now</button>');
      if(b.status==="payment_pending"&&!isExpert&&b.payment?.reference)actions.push('<button class="secondary small" data-booking-action="verify" data-id="'+esc(b.id)+'">Check payment</button>');
      if(["requested","accepted","payment_pending","confirmed"].includes(b.status))actions.push('<button class="secondary small" data-booking-action="cancel" data-id="'+esc(b.id)+'">Cancel</button>');
      if(b.status==="confirmed"&&isExpert)actions.push('<button class="primary small" data-booking-action="complete" data-id="'+esc(b.id)+'">Mark complete</button>');
      return '<article class="expert-item"><div class="item-top"><strong>'+esc(b.serviceTitle)+'</strong><span class="chip">'+esc(b.status.replace(/_/g," "))+'</span></div><p class="muted">'+esc(new Date(b.scheduledAt).toLocaleString())+' · 60 minutes · '+esc(b.sessionMode)+'</p><p>'+(b.serviceMode==="free"?"Free session":esc(b.amount)+" "+esc(b.currency))+'</p>'+(b.learnerMessage?'<p>'+esc(b.learnerMessage)+'</p>':"")+(b.expertResponse?'<p class="muted">Expert: '+esc(b.expertResponse)+'</p>':"")+'<div class="actions">'+actions.join("")+'</div></article>';
    }).join("");
  }catch(error){box.innerHTML='<p class="error">'+esc(error.message)+'</p>';}
}
function openExpertBooking(button){
  const dialog=$("expertBookingDialog");$("bookingExpertProfileId").value=button.dataset.profile;
  $("bookingExpertTitle").textContent=button.dataset.title+" · "+(button.dataset.price?button.dataset.price+" "+button.dataset.currency:"Free");
  const mode=$("bookingServiceMode");mode.innerHTML="";
  if(button.dataset.mode==="both"&&button.dataset.price&&button.dataset.verified==="true"){mode.innerHTML='<option value="paid">Paid session · '+esc(button.dataset.price)+' '+esc(button.dataset.currency)+'</option><option value="free">Free session</option>';}
  else if(button.dataset.mode==="free"||button.dataset.mode==="both"){mode.innerHTML='<option value="free">Free session</option>';}
  else {mode.innerHTML='<option value="paid">Paid session</option>';}
  $("bookingDateTime").value="";$("bookingMessage").value="";$("bookingFormError").textContent="";
  if(typeof dialog.showModal==="function")dialog.showModal();else toast("Your browser does not support the booking dialog.");
}
$("bookingClose").addEventListener("click",()=>$("expertBookingDialog").close());
$("expertBookingForm").addEventListener("submit",async e=>{
  e.preventDefault();const button=$("bookingSubmit");button.disabled=true;$("bookingFormError").textContent="";
  try{
    const local=$("bookingDateTime").value;if(!local)throw new Error("Choose a booking date and time.");
    const date=new Date(local);if(date.getMinutes()!==0)throw new Error("Choose an exact hour, such as 10:00 or 11:00.");
    const result=await api("/api/expert-bookings",{method:"POST",body:JSON.stringify({
      expertProfileId:$("bookingExpertProfileId").value,scheduledAt:date.toISOString(),
      sessionMode:$("bookingSessionMode").value,serviceMode:$("bookingServiceMode").value,
      learnerMessage:$("bookingMessage").value
    })});
    $("expertBookingDialog").close();toast("Booking request sent. The expert must accept it first.");await loadExpertBookings();
  }catch(error){$("bookingFormError").textContent=error.message;}
  finally{button.disabled=false;}
});
document.addEventListener("click",async e=>{
  const book=e.target.closest('[data-action="book-expert"]');if(book){openExpertBooking(book);return;}
  const button=e.target.closest("[data-booking-action]");if(!button)return;
  button.disabled=true;const id=encodeURIComponent(button.dataset.id),action=button.dataset.bookingAction;
  try{
    if(action==="accept"||action==="decline")await api("/api/expert-bookings/"+id+"/respond",{method:"PATCH",body:JSON.stringify({status:action==="accept"?"accepted":"declined"})});
    if(action==="pay"){const d=await api("/api/expert-bookings/"+id+"/initialize-payment",{method:"POST",body:"{}"});if(!d.payment?.authorization_url)throw new Error("Payment link was not returned.");location.href=d.payment.authorization_url;return;}
    if(action==="verify")await api("/api/expert-bookings/"+id+"/verify-payment",{method:"POST",body:"{}"});
    if(action==="cancel"){if(!confirm("Cancel this booking? Paid bookings will require admin refund review."))return;await api("/api/expert-bookings/"+id+"/cancel",{method:"POST",body:JSON.stringify({reason:"Cancelled by booking participant."})});}
    if(action==="complete")await api("/api/expert-bookings/"+id+"/complete",{method:"PATCH",body:"{}"});
    toast("Booking updated.");await loadExpertBookings();
  }catch(error){toast(error.message);await loadExpertBookings();}
  finally{button.disabled=false;}
});
async function discoverExperts(){
  const params=new URLSearchParams();
  if($("expertFilterCategory").value)params.set("category",$("expertFilterCategory").value);
  if($("expertFilterMode").value)params.set("serviceMode",$("expertFilterMode").value);
  if($("expertFilterSkill").value.trim())params.set("skill",$("expertFilterSkill").value.trim());
  if($("expertFilterLanguage").value)params.set("language",$("expertFilterLanguage").value);
  if($("expertFilterTeaching").value)params.set("teachingLevel",$("expertFilterTeaching").value);
  if($("expertFilterExperience").value)params.set("experienceLevel",$("expertFilterExperience").value);
  $("expertResults").innerHTML='<div class="empty">Finding experts…</div>';
  try{const data=await api("/api/experts/discover?"+params.toString());$("expertResults").innerHTML=renderExperts(data.experts||[]);}
  catch(e){$("expertResults").innerHTML='<p class="error">'+esc(e.message)+'</p>';}
}
$("expertForm").addEventListener("submit",async e=>{
  e.preventDefault();$("expertError").textContent="";const button=$("expertSave");button.disabled=true;
  const payload={
    title:$("expertTitle").value,category:$("expertCategory").value,experienceLevel:$("expertLevel").value,
    skills:$("expertSkills").value.split(",").map(v=>v.trim()).filter(Boolean),
    description:$("expertDescription").value,experienceYears:Number($("expertYears").value),
    teachingLevels:[$("expertTeaching").value],languages:[$("expertLanguages").value],
    availability:$("expertAvailability").value,serviceMode:$("expertServiceMode").value,
    priceCurrency:$("expertCurrency").value,priceAmount:$("expertPrice").value||null
  };
  try{await api("/api/experts/me",{method:"PUT",body:JSON.stringify(payload)});toast("Expert profile saved. It is not verified yet.");await discoverExperts();}
  catch(err){$("expertError").textContent=err.message;}
  finally{button.disabled=false;}
});

$("expertVerifySubmit").addEventListener("click",async()=>{
  const button=$("expertVerifySubmit"),status=$("expertVerifyStatus"),files=Array.from($("expertVerifyFiles").files||[]);
  if(!files.length||files.length>5){status.textContent="Upload between 1 and 5 certificate documents.";return;}
  if(files.some(file=>file.size>5*1024*1024)||files.reduce((sum,file)=>sum+file.size,0)>10*1024*1024){status.textContent="Each file must be 5 MB or smaller and total uploads must not exceed 10 MB.";return;}
  const allowed=["application/pdf","image/jpeg","image/png","image/webp"];
  if(files.some(file=>!allowed.includes(file.type))){status.textContent="Only PDF, JPG, PNG and WEBP files are accepted.";return;}
  button.disabled=true;status.textContent="Preparing certificate documents…";
  try{
    const documents=await Promise.all(files.map(file=>new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onload=()=>resolve({name:file.name,data:String(reader.result)});reader.onerror=()=>reject(new Error("Could not read "+file.name));reader.readAsDataURL(file);
    })));
    status.textContent="Uploading documents securely…";
    const result=await api("/api/experts/me/verification-request",{method:"POST",body:JSON.stringify({fullName:$("expertVerifyName").value,credentials:$("expertVerifyCredentials").value,evidenceUrl:$("expertVerifyLink").value,documents})});
    status.textContent=result.message||"Request submitted.";button.disabled=true;
  }catch(error){status.textContent=error.message;button.disabled=false;}
});

$("expertToggle").addEventListener("click",async()=>{
  const button=$("expertToggle");button.disabled=true;
  const nextStatus=button.dataset.status==="paused"?"active":"paused";
  try{await api("/api/experts/me/status",{method:"PATCH",body:JSON.stringify({status:nextStatus})});button.dataset.status=nextStatus;button.textContent=nextStatus==="paused"?"Resume Expert Profile":"Pause Expert Profile";toast(nextStatus==="paused"?"Your expert profile is paused.":"Your expert profile is active.");await discoverExperts();}
  catch(error){toast(error.message);}
  finally{button.disabled=false;}
});
$("expertRefresh").addEventListener("click",discoverExperts);
$("expertFilterCategory").addEventListener("change",discoverExperts);
$("expertFilterMode").addEventListener("change",discoverExperts);
$("expertFilterLanguage").addEventListener("change",discoverExperts);
$("expertFilterTeaching").addEventListener("change",discoverExperts);
$("expertFilterExperience").addEventListener("change",discoverExperts);
$("expertFilterSkill").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();discoverExperts();}});

// Intent Network drawer navigation. Profile and expert discovery are opened from this menu.
const menu=$("intentMenu"),menuBackdrop=$("intentMenuBackdrop"),menuOpen=$("intentMenuOpen"),menuClose=$("intentMenuClose");
function openIntentMenu(){menu.classList.add("open");menuBackdrop.hidden=false;menu.setAttribute("aria-hidden","false");menu.removeAttribute("inert");menuOpen.setAttribute("aria-expanded","true");document.body.classList.add("intent-menu-open");menuClose.focus();}
function closeIntentMenu(){menu.classList.remove("open");menuBackdrop.hidden=true;menu.setAttribute("aria-hidden","true");menu.setAttribute("inert","");menuOpen.setAttribute("aria-expanded","false");document.body.classList.remove("intent-menu-open");menuOpen.focus();}
menuOpen.addEventListener("click",openIntentMenu);
menuClose.addEventListener("click",closeIntentMenu);
menuBackdrop.addEventListener("click",closeIntentMenu);
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!menuBackdrop.hidden)closeIntentMenu();});
menu.querySelectorAll("[data-intent-target]").forEach(item=>item.addEventListener("click",()=>{
  const target=$(item.dataset.intentTarget);if(!target)return;
  if(item.dataset.reveal==="true")target.hidden=false;
  closeIntentMenu();
  target.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"});
}));
async function prefillFromPrivateGoal(){const goalId=new URLSearchParams(window.location.search).get("goalId");if(!goalId)return;try{const data=await api("/api/goals");const goal=(data.goals||[]).find(item=>String(item._id)===String(goalId));if(!goal){toast("That Goal could not be found. It remains private.");return;}const categoryMap={learn_skill:"technology",grow_business:"business",learn_english:"education",become_creator:"creator",fitness:"health",career:"career",personal_growth:"personal_growth",other:"other"};$("headline").value=("Looking for support with: "+goal.title).slice(0,100);$("need").value=("I am working toward: "+goal.title+(goal.description?" — "+goal.description:"")).slice(0,500);$("category").value=categoryMap[goal.category]||"other";$("mode").value="mentor";$("visibility").value="private";$("languages").value="en";$("goalDraftNotice").hidden=false; $("createIntentSection").scrollIntoView({behavior:"smooth",block:"start"});}catch(error){toast("Could not prepare a Goal draft: "+error.message);}}
Promise.all([loadCards(),loadRequests(),loadExpertProfile(),discoverExperts(),loadExpertBookings()]).catch(e=>toast(e.message));
prefillFromPrivateGoal();
})();