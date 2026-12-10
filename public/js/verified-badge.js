(function(){
"use strict";
const token=localStorage.getItem("token");
const $=id=>document.getElementById(id);
const message=(text,error=false)=>{const el=$("vbMessage");el.textContent=text;el.className="vb-message show"+(error?" error":"");};
if(!token){location.href="/login.html";return;}
const headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"};
async function api(url,options={}){const r=await fetch(url,{...options,headers:{...headers,...(options.headers||{})}});let d={};try{d=await r.json()}catch(e){}if(!r.ok||!d.success)throw new Error(d.message||"Request failed.");return d;}
function render(s,note){
 const status=s.verificationStatus||"not_applied";
 $("vbStatus").textContent=s.badgeActive?"Active":status.replace(/_/g," ");
 $("vbStatus").className="vb-pill "+(s.badgeActive?"active":status);
 $("vbSummary").textContent=s.badgeActive?"Your Verified Badge is active on your profile.":status==="approved"?(s.paymentRequired?"Your identity is approved. Complete the subscription payment to activate your badge.":"Your identity is approved. Your legacy plan does not require payment."):status==="pending"?"Your application is waiting for the 2Chat review team.":status==="rejected"?"Your application was not approved. Review the note below before applying again.":"Apply for identity verification to begin.";
 $("vbPlan").hidden=false;
 $("vbPlan").textContent=s.plan==="legacy_free_forever"?"Legacy account: Free forever. No subscription payment is required.":"Plan: ₦1,500 every 30 days after identity approval.";
 $("vbReviewNote").hidden=!note;$("vbReviewNote").textContent=note||"";
 $("vbApplicationCard").hidden=!(status==="not_applied"||status==="rejected");
 $("vbPaymentCard").hidden=!(status==="approved"&&!s.badgeActive&&s.paymentRequired);
 if(s.badgeActive){$("vbApplicationCard").hidden=true;$("vbPaymentCard").hidden=true;}
}
async function load(){
 try{
  const d=await api("/api/verified-badge/status");
  render(d.verifiedBadge,d.reviewNote);
  const ref=new URLSearchParams(location.search).get("reference");
  if(ref){message("Payment return received. Confirming your Paystack transaction…");try{await api("/api/verified-badge/payments/verify",{method:"POST",body:JSON.stringify({reference:ref})});message("Payment confirmed. Your badge subscription has been activated.");}catch(e){message(e.message,true);}const fresh=await api("/api/verified-badge/status");render(fresh.verifiedBadge,fresh.reviewNote);}
 }catch(e){message(e.message,true);}
}
$("vbApplicationForm").addEventListener("submit",async e=>{
 e.preventDefault();const btn=$("vbSubmit");btn.disabled=true;
 try{const links=$("vbLinks").value.split(/\n/).map(x=>x.trim()).filter(Boolean);if(links.length>5)throw new Error("Enter no more than five public links.");await api("/api/verified-badge/apply",{method:"POST",body:JSON.stringify({fullName:$("vbFullName").value,reason:$("vbReason").value,publicLinks:links})});message("Application submitted successfully.");await load();}
 catch(e){message(e.message,true);}finally{btn.disabled=false;}
});
$("vbPay").addEventListener("click",async()=>{
 const btn=$("vbPay");btn.disabled=true;
 try{const d=await api("/api/verified-badge/payments/initialize",{method:"POST",body:"{}"});if(!d.payment||!d.payment.authorizationUrl)throw new Error("Paystack checkout link was not returned.");location.href=d.payment.authorizationUrl;}
 catch(e){message(e.message,true);btn.disabled=false;}
});
load();
})();