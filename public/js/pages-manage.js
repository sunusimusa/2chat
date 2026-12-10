(async function(){
"use strict";
const root=document.getElementById("pagesList"),notice=document.getElementById("notice"),count=document.getElementById("pageCount");
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function token(){return localStorage.getItem("token")||"";}
async function api(url,options={}){
 const t=token();if(!t){location.replace("/login.html");throw new Error("Please log in to manage your Pages.");}
 const headers=new Headers(options.headers||{});headers.set("Authorization","Bearer "+t);
 if(options.body&&!headers.has("Content-Type"))headers.set("Content-Type","application/json");
 const response=await fetch(url,{...options,headers});let data={};try{data=await response.json();}catch(_){}
 if(response.status===401||response.status===403){throw new Error(data.message||"Your session cannot access this Page.");}
 if(!response.ok||data.success===false)throw new Error(data.message||"Request failed.");
 return data;
}
function addApplicationForm(card,page){
 const form=el("form",undefined,"apply-form");
 const reasonLabel=el("label","Why should this Page receive verification?");const reason=el("textarea");reason.required=true;reason.minLength=20;reason.maxLength=1000;reason.placeholder="Explain what this Page represents and why it should be verified (at least 20 characters).";
 const linksLabel=el("label","Supporting public links (optional, up to 5)");
 const linksWrap=el("div");const inputs=[];
 for(let i=0;i<5;i++){const input=el("input");input.type="url";input.placeholder="https://…";input.maxLength=2048;input.setAttribute("aria-label","Supporting link "+(i+1));inputs.push(input);linksWrap.append(input);}
 const help=el("small","Add official website, public social profiles, or other evidence that helps confirm the Page’s identity.");
 const submit=el("button","Submit verification request");submit.type="submit";
 form.append(reasonLabel,reason,linksLabel,linksWrap,help,submit);
 form.addEventListener("submit",async event=>{
  event.preventDefault();if(!form.reportValidity())return;
  const publicLinks=inputs.map(input=>input.value.trim()).filter(Boolean);
  submit.disabled=true;notice.textContent="Submitting application…";
  try{
   await api("/api/pages/"+encodeURIComponent(page.id)+"/verification/apply",{method:"POST",body:JSON.stringify({reason:reason.value.trim(),publicLinks})});
   notice.textContent="Your Page verification request has been submitted.";
   await load();
  }catch(error){notice.textContent=error.message;submit.disabled=false;}
 });
 card.append(form);
}
async function load(){
 root.textContent="Loading…";notice.textContent="";
 try{
  const data=await api("/api/pages/mine");
  const pages=Array.isArray(data.pages)?data.pages:[];
  count.textContent=(data.pagesOwnedCount||0)+"/"+(data.maxPages||5)+" Pages";
  root.replaceChildren();
  if(!pages.length){root.append(el("div","You have not created a Page yet.","empty"));notice.textContent="Create a Page first, then return here to apply for verification.";return;}
  pages.forEach(page=>{
   const card=el("article",undefined,"page-card");
   card.append(el("h3",page.name+" · @"+page.username));
   card.append(el("p",page.category||"Page"));
   const status=page.pageStatus==="suspended"?"Page suspended":page.verificationStatus||"not_applied";
   const badge=el("span",status.replace("_"," "),"status "+(page.verificationStatus||""));
   if(page.pageStatus==="suspended")badge.className="status suspended";
   card.append(badge);
   if(page.verificationStatus==="pending")card.append(el("p","Your request is waiting for the 2Chat review team."));
   if(page.verificationStatus==="approved")card.append(el("p","This Page has been verified."));
   if(page.verificationStatus==="rejected"){
    card.append(el("p","Your previous request was not approved."));
    if(page.verificationReviewNote)card.append(el("p","Review note: "+page.verificationReviewNote,"review-note"));
   }
   if(page.pageStatus!=="active")card.append(el("p","Only active Pages can apply for verification."));
   else if(["not_applied","rejected"].includes(page.verificationStatus||"not_applied"))addApplicationForm(card,page);
   root.append(card);
  });
  notice.textContent="Your Page verification status is shown below.";
 }catch(error){root.textContent=error.message;notice.textContent="";}
}
load();
})();