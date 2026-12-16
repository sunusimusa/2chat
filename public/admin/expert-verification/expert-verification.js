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
if(request.evidenceUrl){try{const url=new URL(request.evidenceUrl);if(["http:","https:"].includes(url.protocol)){const a=el("a",url.href);a.href=url.href;a.target="_blank";a.rel="noopener noreferrer";card.append(a);}}catch(_){}}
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
await load();
})();