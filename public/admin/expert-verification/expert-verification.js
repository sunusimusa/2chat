(async function(){
"use strict";
if(!await window.TwoChatAdminAuth.requireAdmin())return;
const api=window.TwoChatAdminAuth.adminRequest,root=document.getElementById("expertVerificationList"),notice=document.getElementById("expertVerificationNotice");
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
async function load(){
root.textContent="Loading requests…";
try{
const data=await api("/api/admin-center/expert-verification");
root.replaceChildren();
const requests=Array.isArray(data.requests)?data.requests:[];
if(!requests.length){root.append(el("p","There are no pending Expert Verification requests."));return;}
requests.forEach(item=>{
const card=el("article",undefined,"expert-review-card"),request=item.verificationRequest||{},member=item.user||{};
card.append(el("h2",member.username?"@"+member.username:"Unknown member"));
card.append(el("p","Profile: "+(item.title||"Untitled")+" · Category: "+(item.category||"Not specified"),"expert-review-meta"));
card.append(el("p","Applicant full name: "+(request.fullName||"Not provided")));
card.append(el("h3","Qualifications and evidence"));
card.append(el("p",request.credentials||"No qualifications supplied."));
const docs=Array.isArray(request.evidenceDocuments)?request.evidenceDocuments:[];
if(!docs.length)card.append(el("p","No uploaded certificate documents found. Do not approve this request without independently reviewing valid evidence."));
docs.forEach((doc,index)=>{
const view=el("button",(doc.name||("Evidence document "+(index+1)))+" · "+(doc.format||"file")+" · "+Math.ceil((doc.bytes||0)/1024)+" KB","admin-button");
view.type="button";view.addEventListener("click",async()=>{view.disabled=true;try{const access=await api("/api/admin-center/expert-verification/"+encodeURIComponent(item._id)+"/documents/"+index);if(!access.url)throw new Error("Secure document link unavailable.");window.open(access.url,"_blank","noopener,noreferrer");}catch(error){notice.textContent=error.message;}finally{view.disabled=false;}});card.append(view);
});
if(request.evidenceUrl){try{const url=new URL(request.evidenceUrl);if(["http:","https:"].includes(url.protocol)){const a=el("a","Optional portfolio / reference link");a.href=url.href;a.target="_blank";a.rel="noopener noreferrer";card.append(a);}}catch(_){}}
card.append(el("p","Submitted: "+(request.submittedAt?new Date(request.submittedAt).toLocaleString():"Unknown"),"expert-review-meta"));
const note=el("textarea");note.maxLength=500;note.placeholder="Review note (recommended; required when rejecting)";card.append(note);
const actions=el("div",undefined,"expert-review-actions"),approve=el("button","Approve as Verified","admin-button"),reject=el("button","Reject Request","admin-button reject");
async function review(status){
if(status==="rejected"&&!note.value.trim()){notice.textContent="Add a review note explaining why this request is rejected.";note.focus();return;}
if(!window.confirm(status==="verified"?"Confirm that you reviewed the evidence and approve this Expert Profile as Verified?":"Confirm rejection of this Expert Verification request?"))return;
approve.disabled=true;reject.disabled=true;
try{const result=await api("/api/admin-center/expert-verification/"+encodeURIComponent(item._id),{method:"PATCH",body:JSON.stringify({status,reviewNote:note.value})});notice.textContent=result.message||"Review saved.";card.remove();if(!root.querySelector(".expert-review-card"))root.append(el("p","There are no pending Expert Verification requests."));}
catch(error){notice.textContent=error.message;approve.disabled=false;reject.disabled=false;}
}
approve.addEventListener("click",()=>review("verified"));reject.addEventListener("click",()=>review("rejected"));actions.append(approve,reject);card.append(actions);root.append(card);
});
}catch(error){root.textContent=error.message;}
}

async function loadRefunds(){
const list=document.getElementById("expertRefundList"),status=document.getElementById("expertRefundNotice");
if(!list)return;
list.textContent="Loading refund requests…";
try{
const data=await api("/api/admin-center/expert-booking-refunds");
list.replaceChildren();
const requests=Array.isArray(data.requests)?data.requests:[];
if(!requests.length){list.append(el("p","There are no pending Expert Booking refunds."));return;}
requests.forEach(item=>{
const card=el("article",undefined,"expert-review-card"),learner=item.learner||{},expert=item.expert||{};
card.append(el("h2","Booking refund · "+(item.amount||0)+" "+(item.currency||"NGN")));
card.append(el("p","Learner: @"+(learner.username||"Unknown")+" · Expert: @"+(expert.username||"Unknown")));
card.append(el("p","Service: "+(item.serviceTitle||"Expert session")+" · Date: "+(item.scheduledAt?new Date(item.scheduledAt).toLocaleString():"Unknown")));
card.append(el("p","Payment reference: "+(item.payment?.reference||"Not available")));
card.append(el("p","Refund status: "+(item.status==="refund_attention"?"Needs attention · "+(item.payment?.refundStatus||"manual review"):item.status==="refund_failed"?"Previous attempt failed · "+(item.payment?.refundStatus||"failed"):"Awaiting admin review")));
card.append(el("p","Cancellation reason: "+(item.cancellation?.reason||"Not supplied")));
if(item.status==="refund_attention"){card.append(el("p","Manual action required: check this exact refund in the Paystack Dashboard and resolve the customer bank-details or uncertain-response issue. Do not approve another refund or mark this booking refunded manually. This card will update when Paystack sends a verified webhook."));list.append(card);return;}
const note=el("textarea");note.maxLength=500;note.placeholder="Admin review note";card.append(note);
const actions=el("div",undefined,"expert-review-actions"),approve=el("button",item.status==="refund_failed"?"Retry refund after confirmed failure":"Approve & initiate refund","admin-button"),reject=el("button","Reject refund","admin-button reject");
async function decide(decision){
if(!window.confirm(decision==="approve"?"Initiate a Paystack refund for this booking? The refund may take time to complete.":"Reject this refund request?"))return;
approve.disabled=true;reject.disabled=true;
try{
const result=await api("/api/admin-center/expert-booking-refunds/"+encodeURIComponent(item.id),{method:"PATCH",body:JSON.stringify({decision,note:note.value})});
status.textContent=result.message||(decision==="approve"?"Refund initiated; waiting for Paystack confirmation.":"Refund request rejected.");
card.remove();if(!list.querySelector(".expert-review-card"))list.append(el("p","There are no pending Expert Booking refunds."));
}catch(error){status.textContent=error.message;approve.disabled=false;reject.disabled=false;}
}
approve.addEventListener("click",()=>decide("approve"));reject.addEventListener("click",()=>decide("reject"));actions.append(approve,reject);card.append(actions);list.append(card);
});
}catch(error){list.textContent=error.message;}
}

await load();
await loadRefunds();
})();