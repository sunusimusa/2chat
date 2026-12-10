(async function(){
"use strict";
const root=document.getElementById("pagesList"),notice=document.getElementById("notice"),count=document.getElementById("pageCount");
const createButton=document.getElementById("createPageBtn"),createWrap=document.getElementById("createPageFormWrap");
let maxPages=5;
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function token(){return localStorage.getItem("token")||"";}
async function api(url,options={}){
 const t=token();if(!t){location.replace("/login.html");throw new Error("Please log in to manage your Pages.");}
 const headers=new Headers(options.headers||{});headers.set("Authorization","Bearer "+t);
 if(options.body&&!(options.body instanceof FormData)&&!headers.has("Content-Type"))headers.set("Content-Type","application/json");
 const response=await fetch(url,{...options,headers});let data={};try{data=await response.json();}catch(_){}
 if(response.status===401||response.status===403){throw new Error(data.message||"Your session cannot access this Page.");}
 if(!response.ok||data.success===false)throw new Error(data.message||"Request failed.");
 return data;
}
function updateCreateAvailability(ownedCount){
 const atLimit=ownedCount>=maxPages;
 createButton.disabled=atLimit;
 createButton.textContent=atLimit?"Page limit reached (5/5)":"＋ Create a Page";
 createButton.setAttribute("aria-disabled",String(atLimit));
}
function buildCreateForm(){
 if(!createWrap.hidden)return;
 createWrap.replaceChildren();
 const form=el("form",undefined,"create-form");
 const fields=[
  {key:"name",label:"Page name",placeholder:"e.g. Sunusi Digital Services",max:80,min:2,required:true},
  {key:"username",label:"Page username",placeholder:"e.g. sunusidigital",max:30,min:3,required:true},
  {key:"category",label:"Category",placeholder:"e.g. Business, Education, Community",max:60,min:2,required:true}
 ];
 const controls={};
 fields.forEach(field=>{
  const label=el("label",field.label);label.htmlFor="createPage_"+field.key;
  const input=el("input");input.id=label.htmlFor;input.name=field.key;input.type="text";input.placeholder=field.placeholder;input.maxLength=field.max;input.minLength=field.min;input.required=field.required;input.autocomplete="off";
  if(field.key==="username"){input.pattern="[a-zA-Z0-9][a-zA-Z0-9._-]{1,28}[a-zA-Z0-9]";input.title="Use 3–30 letters, numbers, dots, underscores or hyphens. Start and end with a letter or number.";input.addEventListener("input",()=>{input.value=input.value.toLowerCase().replace(/\s+/g,"");});}
  controls[field.key]=input;form.append(label,input);
 });
 const descLabel=el("label","Description (optional)");descLabel.htmlFor="createPage_description";
 const description=el("textarea");description.id=descLabel.htmlFor;description.name="description";description.maxLength=2000;description.placeholder="Tell people what this Page is about.";description.rows=4;

 const imageSection=el("div",undefined,"page-image-fields");
 const imageInputs={};
 const imagePreviews={};
 const imageObjectUrls={avatar:"",cover:""};
 [
  {key:"avatar",label:"Page avatar",help:"Square profile image. JPG, PNG or WEBP; maximum 5 MB."},
  {key:"cover",label:"Page banner / cover",help:"Wide banner image. JPG, PNG or WEBP; maximum 5 MB."}
 ].forEach(item=>{
  const group=el("div",undefined,"image-field");
  const label=el("label",item.label);label.htmlFor="createPage_"+item.key;
  const input=el("input");input.id=label.htmlFor;input.type="file";input.name=item.key;input.accept="image/jpeg,image/png,image/webp";input.setAttribute("aria-label",item.label);
  const preview=el("img",undefined,"image-preview");preview.alt=item.label+" preview";preview.hidden=true;
  const helpText=el("small",item.help);
  input.addEventListener("change",()=>{
   if(imageObjectUrls[item.key])URL.revokeObjectURL(imageObjectUrls[item.key]);
   imageObjectUrls[item.key]="";preview.removeAttribute("src");preview.hidden=true;
   const file=input.files&&input.files[0];if(!file)return;
   if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){
    input.value="";notice.textContent="Choose a JPG, PNG or WEBP image no larger than 5 MB.";return;
   }
   imageObjectUrls[item.key]=URL.createObjectURL(file);preview.src=imageObjectUrls[item.key];preview.hidden=false;
  });
  imageInputs[item.key]=input;imagePreviews[item.key]=preview;
  group.append(label,input,preview,helpText);imageSection.append(group);
 });

 const hint=el("small","Your Page username will be public and must be unique. You can own up to five Pages.");
 const actions=el("div",undefined,"form-actions");
 const cancel=el("button","Cancel","secondary-button");cancel.type="button";cancel.addEventListener("click",()=>{createWrap.hidden=true;Object.values(imageObjectUrls).forEach(url=>{if(url)URL.revokeObjectURL(url);});createWrap.replaceChildren();createButton.focus();});
 const submit=el("button","Create Page","primary-button");submit.type="submit";
 actions.append(cancel,submit);form.append(descLabel,description,imageSection,hint,actions);
 form.addEventListener("submit",async event=>{
  event.preventDefault();if(!form.reportValidity())return;
  const payload={name:controls.name.value.trim(),username:controls.username.value.trim().toLowerCase(),category:controls.category.value.trim(),description:description.value.trim()};
  submit.disabled=true;cancel.disabled=true;notice.textContent="Creating your Page…";
  try{
   const result=await api("/api/pages",{method:"POST",body:JSON.stringify(payload)});
   const pageId=result.page&&result.page.id;
   if(!pageId)throw new Error("Page was created, but its ID was not returned. Refresh My Pages before retrying.");
   const uploadErrors=[];
   for(const field of ["avatar","cover"]){
    const file=imageInputs[field].files&&imageInputs[field].files[0];
    if(!file)continue;
    const uploadBody=new FormData();uploadBody.append("image",file);
    try{
     await api("/api/pages/"+encodeURIComponent(pageId)+"/media/"+field,{method:"POST",body:uploadBody});
    }catch(uploadError){
     uploadErrors.push((field==="avatar"?"Avatar":"Banner")+": "+uploadError.message);
    }
   }
   Object.values(imageObjectUrls).forEach(url=>{if(url)URL.revokeObjectURL(url);});
   createWrap.hidden=true;createWrap.replaceChildren();
   notice.textContent=uploadErrors.length
    ?"Page created. "+uploadErrors.join(" ")+" You can retry the image upload later."
    :(result.message||"Your Page has been created.");
   await load();
  }catch(error){notice.textContent=error.message;submit.disabled=false;cancel.disabled=false;}
 });
 createWrap.append(form);createWrap.hidden=false;controls.name.focus();
}
createButton.addEventListener("click",buildCreateForm);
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
  maxPages=data.maxPages||5;
  const ownedCount=Number(data.pagesOwnedCount)||0;
  count.textContent=ownedCount+"/"+maxPages+" Pages";
  updateCreateAvailability(ownedCount);
  root.replaceChildren();
  if(!pages.length){root.append(el("div","You have not created a Page yet. Use Create a Page above to get started.","empty"));notice.textContent="Create your first Page to begin.";return;}
  pages.forEach(page=>{
   const card=el("article",undefined,"page-card");
   card.append(el("h3",page.name+" · @"+page.username));
   card.append(el("p",page.category||"Page"));
   if(page.description)card.append(el("p",page.description));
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
