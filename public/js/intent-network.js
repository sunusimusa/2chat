(() => {
"use strict";
const API="/api/intent-network", $=id=>document.getElementById(id), t=(key,fallback)=>window.TwoChatI18n?.t(key,fallback)||fallback;
const state={cards:[],matchesByCard:{}};
function authHeaders(json=false){const token=localStorage.getItem("token");if(!token){location.href="/login.html";throw new Error("Please log in.");}return {...(json?{"Content-Type":"application/json"}:{}),Authorization:"Bearer "+token};}
async function api(path,options={}){const res=await fetch((path.startsWith("/api/")?path:API+path),{...options,headers:authHeaders(Boolean(options.body))});const data=await res.json().catch(()=>({}));if(res.status===401){location.href="/login.html";}if(!res.ok||data.success===false)throw new Error(data.message||"Request failed.");return data;}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function safeAvatarUrl(value){const raw=String(value??"").trim();if(!raw)return "/images/default.png";if(raw.startsWith("/")&&!raw.startsWith("//"))return raw;try{const url=new URL(raw,window.location.origin);if(url.protocol==="https:"||url.protocol==="http:")return url.href;}catch{}return "/images/default.png";}
let toastTimer;function toast(msg){$("toast").textContent=msg;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),2600);}
function categoryLabel(v){const keys={technology:"option.technology",business:"option.business",education:"option.education",career:"option.career",creator:"option.creator",health:"option.health",personal_growth:"option.personalGrowth",other:"option.other"};return keys[v]?t(keys[v],v):v;}
function languageLabel(v){const keys={en:"language.english",ha:"language.hausa",fr:"language.french",es:"language.spanish",ar:"language.arabic"};return keys[v]?t(keys[v],v):v;}
async function loadCards(){const data=await api("/cards");state.cards=data.cards||[];renderCards();}
function renderCards(){
  $("myCards").innerHTML=state.cards.length?state.cards.map(c=>`
    <article class="intent-item"><div class="item-top"><strong>${esc(c.headline)}</strong><span class="chip">${esc(c.status==="paused"?t("intent.ui.paused","Paused"):t("intent.ui.active","Active"))}</span></div>
    <p>${esc(c.need)}</p>${c.offer?`<p class="muted"><b>${esc(t("intent.ui.offer","What I can offer:"))}</b> ${esc(c.offer)}</p>`:""}
    <span class="chip">${esc(categoryLabel(c.category))}</span><span class="chip">${esc(t("intent.ui."+c.visibility,c.visibility))}</span>
    ${c.region?`<span class="chip">${esc(c.region)}</span>`:""}<span class="chip">${esc(t("option."+({"not_specified":"notSpecified"}[c.availability]||c.availability),c.availability||""))}</span>
    ${c.expiresAt?`<span class="chip">${esc(t("intent.ui.expires","Expires"))} ${esc(new Date(c.expiresAt).toLocaleDateString())}</span>`:""}
    <div class="actions"><button data-action="matches" data-id="${esc(c._id)}">${esc(t("intent.ui.findMatches","Find matching people"))}</button><button data-action="edit" data-id="${esc(c._id)}">${esc(t("intent.ui.edit","Edit"))}</button><button data-action="pause" data-id="${esc(c._id)}" data-status="${esc(c.status)}">${esc(c.status==="paused"?t("intent.ui.resume","Resume"):t("intent.ui.pause","Pause"))}</button><button class="danger" data-action="delete" data-id="${esc(c._id)}">${esc(t("intent.ui.delete","Delete"))}</button></div>
    <div class="matches" id="matches-${esc(c._id)}">${state.matchesByCard[c._id]||""}</div></article>`).join(""):`<div class="empty">${esc(t("intent.ui.noCards","You do not have an Intent Card yet. Create your first one above."))}</div>`;
}
function renderMatches(items){
  if(!items.length)return `<p class="muted">${esc(t("intent.ui.noMatches","No meaningful matches found yet."))}</p>`;
  return items.map(m=>`<article class="match-item"><a class="network-member-link" href="/intent-network-profile.html?username=${encodeURIComponent(m.member.username)}"><img class="network-member-avatar" src="${esc(safeAvatarUrl(m.member.avatar))}" alt=""><strong>${esc(m.member.username)}</strong></a><p class="muted">${esc(m.card.headline)}</p><p>${esc(m.card.offer||m.card.need)}</p><span class="chip">${esc(categoryLabel(m.card.category))}</span><p class="reason">${esc((m.reasons||[]).join(" · "))}</p><button class="primary small" data-action="connect" data-card="${esc(m.card.id)}">${esc(t("intent.ui.sendRequest","Send connection request"))}</button></article>`).join("");
}
async function discover(id){
  const box=$("matches-"+id);box.innerHTML=`<div class="empty">${esc(t("intent.ui.findingMatches","Finding people who may be a good match…"))}</div>`;
  try{const data=await api("/cards/"+encodeURIComponent(id)+"/matches");box.innerHTML=renderMatches(data.matches||[]);}
  catch(e){box.innerHTML='<p class="error">'+esc(e.message)+'</p>';}
}
async function loadRequests(){
  const data=await api("/requests"),list=data.requests||[];
  $("requests").innerHTML=list.length?list.map(r=>{
    const incoming=Boolean(r.isIncoming),member=incoming?r.requester:r.recipient;
    const status=t("intent.ui."+r.status,r.status);
    return `<article class="request-item"><div class="request-person">
      <img class="request-avatar" src="${esc(safeAvatarUrl(member?.avatar))}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='/images/default.png'">
      <span class="request-name-stack"><strong>${esc(r.requester?.username||t("intent.ui.member","Member"))}</strong>${r.requesterIsVerified?`<span class="request-verified-badge" title="${esc(t("intent.ui.verified","Verified"))}" aria-label="${esc(t("intent.ui.verified","Verified"))}">✓ ${esc(t("intent.ui.verified","Verified"))}</span>`:""}</span>
      <span class="request-name-arrow" aria-hidden="true">→</span>
      <span class="request-name-stack"><strong>${esc(r.recipient?.username||t("intent.ui.member","Member"))}</strong>${r.recipientIsVerified?`<span class="request-verified-badge" title="${esc(t("intent.ui.verified","Verified"))}" aria-label="${esc(t("intent.ui.verified","Verified"))}">✓ ${esc(t("intent.ui.verified","Verified"))}</span>`:""}</span>
      </div><p class="muted">${esc(r.intentCard?.headline||t("intent.ui.intentCard","Intent Card"))} · ${esc(status)}</p>${r.message?`<p>${esc(r.message)}</p>`:""}
      ${r.status==="pending"&&incoming?`<div class="actions"><button data-action="respond" data-id="${esc(r._id)}" data-status="accepted">${esc(t("intent.ui.accept","Accept"))}</button><button class="danger" data-action="respond" data-id="${esc(r._id)}" data-status="declined">${esc(t("intent.ui.decline","Decline"))}</button></div>`:""}
      ${r.status==="pending"&&!incoming?`<div class="actions"><button class="danger" data-action="cancel" data-id="${esc(r._id)}">${esc(t("intent.ui.cancelRequest","Cancel request"))}</button></div>`:""}</article>`;
  }).join(""):`<div class="empty">${esc(t("intent.ui.noRequests","No connection requests yet."))}</div>`;
}
function resetIntentEditor(){ $("intentForm").reset(); $("editingIntentId").value=""; $("createButton").innerHTML=t("intent.createIntent","Create Intent Card")+" <span>→</span>"; $("cancelIntentEdit").hidden=true; $("formError").textContent=""; }
function startIntentEdit(id){const card=state.cards.find(item=>String(item._id)===String(id));if(!card)return; $("editingIntentId").value=String(card._id);$("headline").value=card.headline||"";$("need").value=card.need||"";$("offer").value=card.offer||"";$("category").value=card.category||"technology";$("mode").value=card.collaborationMode||"learn_together";$("languages").value=(card.languages||["en"])[0]||"en";$("visibility").value=card.visibility||"private";$("intentRegion").value=card.region||"";$("intentAvailability").value=card.availability||"not_specified";$("intentExpiry").value=card.expiresAt?new Date(card.expiresAt).toISOString().slice(0,10):"";$("createButton").textContent=t("intent.ui.saveCardChanges","Save Intent Card changes");$("cancelIntentEdit").hidden=false;$("formError").textContent="";$("createIntentSection").scrollIntoView({behavior:"smooth",block:"start"});}
$("cancelIntentEdit").addEventListener("click",resetIntentEditor);
$("intentForm").addEventListener("submit",async e=>{e.preventDefault();$("formError").textContent="";const b=$("createButton"),editingId=$("editingIntentId").value;b.disabled=true;const payload={headline:$("headline").value,need:$("need").value,offer:$("offer").value,category:$("category").value,collaborationMode:$("mode").value,languages:[$("languages").value],visibility:$("visibility").value,region:$("intentRegion").value,availability:$("intentAvailability").value,expiresAt:$("intentExpiry").value||null};try{await api(editingId?"/cards/"+encodeURIComponent(editingId):"/cards",{method:editingId?"PATCH":"POST",body:JSON.stringify(payload)});resetIntentEditor();toast(editingId?t("intent.ui.cardUpdated","Intent Card updated."):t("intent.ui.cardCreated","Your Intent Card has been created."));await loadCards();}catch(err){$("formError").textContent=err.message;}finally{b.disabled=false;}});
document.addEventListener("click",async e=>{const b=e.target.closest("button[data-action]");if(!b)return;const action=b.dataset.action,id=b.dataset.id;b.disabled=true;try{if(action==="matches")await discover(id);if(action==="edit"){startIntentEdit(id);return;}if(action==="pause"){await api("/cards/"+encodeURIComponent(id),{method:"PATCH",body:JSON.stringify({status:b.dataset.status==="paused"?"active":"paused"})});await loadCards();toast(t("intent.ui.cardUpdated","Intent Card updated."));}if(action==="delete"){if(!confirm(t("intent.ui.confirmDelete","Are you sure you want to delete this Intent Card?")))return;await api("/cards/"+encodeURIComponent(id),{method:"DELETE"});await loadCards();toast(t("intent.ui.cardDeleted","Intent Card deleted."));}if(action==="connect"){await api("/cards/"+encodeURIComponent(b.dataset.card)+"/requests",{method:"POST",body:JSON.stringify({message:t("intent.ui.defaultConnectionNote","Hello, I saw your Intent Card and would like to discuss how we could help each other.")})});toast(t("intent.ui.requestSent","Connection request sent."));b.textContent=t("intent.ui.sent","Sent");await loadRequests();}if(action==="cancel"){await api("/requests/"+encodeURIComponent(id)+"/cancel",{method:"PATCH"});await loadRequests();toast(t("intent.ui.requestCancelled","Connection request cancelled."));}if(action==="respond"){await api("/requests/"+encodeURIComponent(id)+"/respond",{method:"PATCH",body:JSON.stringify({status:b.dataset.status})});await loadRequests();toast(t("intent.ui.requestUpdated","Request updated."));}}catch(err){toast(err.message);}finally{b.disabled=false;}});
$("refreshButton").addEventListener("click",()=>loadCards().catch(e=>toast(e.message)));$("requestsRefresh").addEventListener("click",()=>loadRequests().catch(e=>toast(e.message)));

async function loadExpertProfile(){
  const data=await api("/api/experts/me").catch(async error=>{throw error;});
  const p=data.profile;if(!p){$("expertToggle").hidden=true;$("expertVerifySubmit").disabled=true;$("expertVerifyStatus").textContent=t("intent.ui.saveExpertFirst","Save your Expert Profile before requesting verification.");return;}
  $("expertVerifySubmit").disabled=p.verificationStatus==="pending"||p.verificationStatus==="verified";$("expertVerifyStatus").textContent=p.verificationStatus==="pending"?t("intent.ui.verifyPending","Your request is awaiting admin review."):p.verificationStatus==="verified"?t("intent.ui.verifyApproved","Your Expert Profile is verified."):p.verificationStatus==="rejected"?t("intent.ui.verifyRejected","Your last request was rejected. You may submit a new request with updated evidence."):t("intent.ui.verifyNotYet","Your profile is not verified yet.");
  $("expertTitle").value=p.title||"";$("expertCategory").value=p.category||"technology";
  $("expertLevel").value=p.experienceLevel||"beginner";$("expertSkills").value=(p.skills||[]).join(", ");
  $("expertDescription").value=p.description||"";$("expertYears").value=p.experienceYears??0;
  $("expertTeaching").value=(p.teachingLevels||["beginner"])[0];$("expertLanguages").value=(p.languages||["en"])[0];
  $("expertAvailability").value=p.availability||"not_specified";$("expertServiceMode").value=p.serviceMode||"free";
  $("expertCurrency").value="NGN";$("expertPrice").value=p.priceAmount??"";
  const toggle=$("expertToggle");toggle.hidden=false;toggle.dataset.status=p.status;toggle.textContent=p.status==="paused"?t("intent.ui.resume","Resume Expert Profile"):t("intent.ui.pause","Pause Expert Profile");
}
function renderExperts(items){
  if(!items.length)return `<div class="empty">${esc(t("intent.ui.noExperts","No active expert profiles found yet. Be the first to share your expertise."))}</div>`;
  return items.map(x=>{
    const canBookPaid=x.verificationStatus==="verified"&&x.serviceMode!=="free"&&x.priceCurrency==="NGN";
    const canBookFree=x.serviceMode==="free"||x.serviceMode==="both";
    const canBook=canBookPaid||canBookFree;
    const bookingMode=canBookPaid?(canBookFree?"both":"paid"):"free";
    const priceVisible=canBookPaid&&Number(x.priceAmount)>0;
    const unsupportedPaid=x.serviceMode!=="free"&&x.priceCurrency!=="NGN";
    return `<article class="expert-item"><div class="item-top"><a class="network-member-link" href="/intent-network-profile.html?username=${encodeURIComponent(x.member.username)}"><img class="network-member-avatar" src="${esc(safeAvatarUrl(x.member.avatar))}" alt=""><strong>${esc(x.member.username)}</strong>${x.verificationStatus==="verified"?`<span class="expert-verified-badge" title="${esc(t("intent.ui.verified","Verified"))}" aria-label="${esc(t("intent.ui.verified","Verified"))}">✓ ${esc(t("intent.ui.verified","Verified"))}</span>`:""}</a></div>
    <h3>${esc(x.title)}</h3><p class="muted">${esc(categoryLabel(x.category))} · ${esc(t("option."+x.experienceLevel,x.experienceLevel))} · ${esc(x.experienceYears)} ${esc(t("intent.ui.years","years"))}</p>
    ${x.matchReason?`<p class="reason">${esc(t(x.matchReason==="Exact skill match"?"intent.ui.exactSkillMatch":"intent.ui.relatedSkillMatch",x.matchReason))}</p>`:""}<p>${esc(x.description)}</p><p><b>${esc(t("intent.ui.skills","Skills:"))}</b> ${esc((x.skills||[]).join(", "))}</p>
    <p class="muted">${esc(t("intent.ui.languages","Languages:"))} ${esc((x.languages||[]).map(languageLabel).join(", ")||t("option.notSpecified","Not specified"))} · ${esc(t("intent.ui.teaching","Teaching:"))} ${esc((x.teachingLevels||[]).map(v=>t("option."+v,v)).join(", "))}</p>
    <span class="chip">${esc(x.serviceMode==="both"?t("intent.ui.freeAndPaid","Free and paid"):x.serviceMode==="free"?t("option.free","Free"):t("option.paid","Paid"))}</span>${priceVisible?`<span class="chip">${esc(t("intent.ui.fromPrice","From"))} ${esc(x.priceAmount)} NGN</span>`:""}
    <p class="muted">${esc(t("intent.ui.availability","Availability:"))} ${esc(t("option."+({"not_specified":"notSpecified"}[x.availability]||x.availability),x.availability))}</p>
    ${canBook?`<button class="primary small" data-action="book-expert" data-profile="${esc(x.id)}" data-title="${esc(x.title)}" data-mode="${esc(bookingMode)}" data-verified="${canBookPaid?"true":"false"}" data-price="${esc(priceVisible?x.priceAmount:"")}" data-currency="NGN">${esc(t("intent.ui.bookSession","Book a session"))}</button>`:`<p class="muted">${esc(unsupportedPaid?t("intent.ui.paidUnavailable","Paid booking is unavailable until this expert updates their price to NGN."):t("intent.ui.paidLocked","Paid bookings unlock after 2Chat verification."))}</p>`}
    ${unsupportedPaid&&canBookFree?`<p class="muted">${esc(t("intent.ui.paidUnavailable","Paid booking is unavailable until this expert updates their price to NGN."))}</p>`:""}
    </article>`;
  }).join("");
}
async function loadExpertBookings(){
  const box=$("expertBookingsList");if(!box)return;
  try{
    const data=await api("/api/expert-bookings/me"),items=data.bookings||[];
    if(!items.length){box.innerHTML=`<div class="empty">${esc(t("intent.ui.noBookings","No expert bookings yet. Choose an expert above to request a session."))}</div>`;return;}
    box.innerHTML=items.map(b=>{
      const isExpert=b.viewerRole==="expert",actions=[];
      if(b.status==="requested"&&isExpert)actions.push(`<button class="primary small" data-booking-action="accept" data-id="${esc(b.id)}">${esc(t("intent.ui.accept","Accept"))}</button>`,`<button class="secondary small" data-booking-action="decline" data-id="${esc(b.id)}">${esc(t("intent.ui.decline","Decline"))}</button>`);
      if(b.status==="payment_pending"&&!isExpert)actions.push(`<button class="primary small" data-booking-action="pay" data-id="${esc(b.id)}">${esc(t("intent.ui.payNow","Pay now"))}</button>`);
      if(b.status==="payment_pending"&&!isExpert&&b.payment?.reference)actions.push(`<button class="secondary small" data-booking-action="verify" data-id="${esc(b.id)}">${esc(t("intent.ui.checkPayment","Check payment"))}</button>`);
      if(["requested","accepted","payment_pending","confirmed"].includes(b.status))actions.push(`<button class="secondary small" data-booking-action="cancel" data-id="${esc(b.id)}">${esc(t("intent.ui.cancel","Cancel"))}</button>`);
      if(b.status==="confirmed"&&isExpert)actions.push(`<button class="primary small" data-booking-action="complete" data-id="${esc(b.id)}">${esc(t("intent.ui.markComplete","Mark complete"))}</button>`);
      const status=t("intent.ui."+b.status,b.status.replace(/_/g," "));
      return `<article class="expert-item"><div class="item-top"><strong>${esc(b.serviceTitle)}</strong><span class="chip">${esc(status)}</span></div>
        <p class="muted">${esc(new Date(b.scheduledAt).toLocaleString())} · ${esc(b.durationMinutes||60)} ${esc(t("intent.ui.minutes","minutes"))} · ${esc(t("option."+b.sessionMode,b.sessionMode))}</p>
        <p>${b.serviceMode==="free"?esc(t("intent.ui.freeSession","Free session")):esc(b.amount)+" "+esc(b.currency)}</p>
        ${b.learnerMessage?`<p>${esc(b.learnerMessage)}</p>`:""}${b.expertResponse?`<p class="muted">${esc(t("intent.ui.expertPrefix","Expert:"))} ${esc(b.expertResponse)}</p>`:""}
        <div class="actions">${actions.join("")}</div></article>`;
    }).join("");
  }catch(error){box.innerHTML='<p class="error">'+esc(error.message)+'</p>';}
}
function openExpertBooking(button){
  const dialog=$("expertBookingDialog");$("bookingExpertProfileId").value=button.dataset.profile;
  $("bookingExpertTitle").textContent=button.dataset.title+" · "+(button.dataset.price?button.dataset.price+" "+button.dataset.currency:t("intent.ui.freeSession","Free session"));
  const mode=$("bookingServiceMode");mode.innerHTML="";
  if(button.dataset.mode==="both"&&button.dataset.price&&button.dataset.verified==="true"){mode.innerHTML=`<option value="paid">${esc(t("intent.ui.paidSession","Paid session"))} · ${esc(button.dataset.price)} ${esc(button.dataset.currency)}</option><option value="free">${esc(t("intent.ui.freeSession","Free session"))}</option>`;}
  else if(button.dataset.mode==="free"||button.dataset.mode==="both"){mode.innerHTML=`<option value="free">${esc(t("intent.ui.freeSession","Free session"))}</option>`;}
  else {mode.innerHTML=`<option value="paid">${esc(t("intent.ui.paidSession","Paid session"))}</option>`;}
  $("bookingDateTime").value="";$("bookingMessage").value="";$("bookingFormError").textContent="";
  if(typeof dialog.showModal==="function")dialog.showModal();else toast(t("intent.ui.browserNoDialog","Your browser does not support the booking dialog."));
}
$("bookingClose").addEventListener("click",()=>$("expertBookingDialog").close());
$("expertBookingForm").addEventListener("submit",async e=>{
  e.preventDefault();const button=$("bookingSubmit");button.disabled=true;$("bookingFormError").textContent="";
  try{
    const local=$("bookingDateTime").value;if(!local)throw new Error(t("intent.ui.chooseDate","Choose a booking date and time."));
    const date=new Date(local);if(date.getMinutes()!==0)throw new Error(t("intent.ui.exactHour","Choose an exact hour, such as 10:00 or 11:00."));
    const result=await api("/api/expert-bookings",{method:"POST",body:JSON.stringify({
      expertProfileId:$("bookingExpertProfileId").value,scheduledAt:date.toISOString(),
      sessionMode:$("bookingSessionMode").value,serviceMode:$("bookingServiceMode").value,
      learnerMessage:$("bookingMessage").value
    })});
    $("expertBookingDialog").close();toast(t("intent.ui.bookingSent","Booking request sent. The expert must accept it first."));await loadExpertBookings();
  }catch(error){$("bookingFormError").textContent=error.message;}
  finally{button.disabled=false;}
});
document.addEventListener("click",async e=>{
  const book=e.target.closest('[data-action="book-expert"]');if(book){openExpertBooking(book);return;}
  const button=e.target.closest("[data-booking-action]");if(!button)return;
  button.disabled=true;const id=encodeURIComponent(button.dataset.id),action=button.dataset.bookingAction;
  try{
    if(action==="accept"||action==="decline")await api("/api/expert-bookings/"+id+"/respond",{method:"PATCH",body:JSON.stringify({status:action==="accept"?"accepted":"declined"})});
    if(action==="pay"){const d=await api("/api/expert-bookings/"+id+"/initialize-payment",{method:"POST",body:"{}"});if(!d.payment?.authorization_url)throw new Error(t("intent.ui.paymentLinkMissing","Payment link was not returned."));location.href=d.payment.authorization_url;return;}
    if(action==="verify")await api("/api/expert-bookings/"+id+"/verify-payment",{method:"POST",body:"{}"});
    if(action==="cancel"){if(!confirm(t("intent.ui.confirmCancel","Cancel this booking? Paid bookings will require admin refund review.")))return;await api("/api/expert-bookings/"+id+"/cancel",{method:"POST",body:JSON.stringify({reason:"Cancelled by booking participant."})});}
    if(action==="complete")await api("/api/expert-bookings/"+id+"/complete",{method:"PATCH",body:"{}"});
    toast(t("intent.ui.bookingUpdated","Booking updated."));await loadExpertBookings();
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
  $("expertResults").innerHTML=`<div class="empty">${esc(t("intent.ui.findingExperts","Finding experts…"))}</div>`;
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
  try{await api("/api/experts/me",{method:"PUT",body:JSON.stringify(payload)});toast(t("intent.ui.profileSaved","Expert profile saved. It is not verified yet."));await discoverExperts();}
  catch(err){$("expertError").textContent=err.message;}
  finally{button.disabled=false;}
});

$("expertVerifySubmit").addEventListener("click",async()=>{
  const button=$("expertVerifySubmit"),status=$("expertVerifyStatus"),files=Array.from($("expertVerifyFiles").files||[]);
  if(!files.length||files.length>5){status.textContent=t("intent.ui.uploadRange","Upload between 1 and 5 certificate documents.");return;}
  if(files.some(file=>file.size>5*1024*1024)||files.reduce((sum,file)=>sum+file.size,0)>10*1024*1024){status.textContent=t("intent.ui.fileSize","Each file must be 5 MB or smaller and total uploads must not exceed 10 MB.");return;}
  const allowed=["application/pdf","image/jpeg","image/png","image/webp"];
  if(files.some(file=>!allowed.includes(file.type))){status.textContent=t("intent.ui.fileTypes","Only PDF, JPG, PNG and WEBP files are accepted.");return;}
  button.disabled=true;status.textContent=t("intent.ui.preparingDocs","Preparing certificate documents…");
  try{
    const documents=await Promise.all(files.map(file=>new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onload=()=>resolve({name:file.name,data:String(reader.result)});reader.onerror=()=>reject(new Error(t("intent.ui.fileReadErrorPrefix","Could not read ")+file.name));reader.readAsDataURL(file);
    })));
    status.textContent=t("intent.ui.uploadingDocs","Uploading documents securely…");
    const result=await api("/api/experts/me/verification-request",{method:"POST",body:JSON.stringify({fullName:$("expertVerifyName").value,credentials:$("expertVerifyCredentials").value,evidenceUrl:$("expertVerifyLink").value,documents})});
    status.textContent=result.message||t("intent.ui.requestSubmitted","Request submitted.");button.disabled=true;
  }catch(error){status.textContent=error.message;button.disabled=false;}
});

$("expertToggle").addEventListener("click",async()=>{
  const button=$("expertToggle");button.disabled=true;
  const nextStatus=button.dataset.status==="paused"?"active":"paused";
  try{await api("/api/experts/me/status",{method:"PATCH",body:JSON.stringify({status:nextStatus})});button.dataset.status=nextStatus;button.textContent=nextStatus==="paused"?t("intent.ui.resume","Resume Expert Profile"):t("intent.ui.pause","Pause Expert Profile");toast(nextStatus==="paused"?t("intent.ui.profilePaused","Your expert profile is paused."):t("intent.ui.profileActive","Your expert profile is active."));await discoverExperts();}
  catch(error){toast(error.message);}
  finally{button.disabled=false;}
});
$("expertRefresh").addEventListener("click",discoverExperts);\n$("expertBookingsRefresh").addEventListener("click",()=>loadExpertBookings().catch(e=>toast(e.message)));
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
async function prefillFromPrivateGoal(){const goalId=new URLSearchParams(window.location.search).get("goalId");if(!goalId)return;try{const data=await api("/api/goals");const goal=(data.goals||[]).find(item=>String(item._id)===String(goalId));if(!goal){toast(t("intent.ui.goalNotFound","That Goal could not be found. It remains private."));return;}const categoryMap={learn_skill:"technology",grow_business:"business",learn_english:"education",become_creator:"creator",fitness:"health",career:"career",personal_growth:"personal_growth",other:"other"};$("headline").value=(t("intent.ui.lookingSupport","Looking for support with: ")+goal.title).slice(0,100);$("need").value=(t("intent.ui.workingToward","I am working toward: ")+goal.title+(goal.description?" — "+goal.description:"")).slice(0,500);$("category").value=categoryMap[goal.category]||"other";$("mode").value="mentor";$("visibility").value="private";$("languages").value="en";$("goalDraftNotice").hidden=false; $("createIntentSection").scrollIntoView({behavior:"smooth",block:"start"});}catch(error){toast(t("intent.ui.goalDraftError","Could not prepare a Goal draft: ")+error.message);}}
async function bootIntentNetwork(){try{await window.TwoChatI18n?.initialize?.();}catch(error){console.warn("Intent Network language initialization failed:",error);}await Promise.all([loadCards(),loadRequests(),loadExpertProfile(),discoverExperts(),loadExpertBookings()]).catch(e=>toast(e.message));prefillFromPrivateGoal();}
window.addEventListener("2chat:languagechange",()=>{renderCards();loadRequests().catch(()=>{});loadExpertProfile().catch(()=>{});discoverExperts();loadExpertBookings();});
bootIntentNetwork();
})();