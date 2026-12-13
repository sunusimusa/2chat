(async function(){
"use strict";
const root=document.getElementById("pagesList"),notice=document.getElementById("notice"),count=document.getElementById("pageCount");
const createButton=document.getElementById("createPageBtn"),createWrap=document.getElementById("createPageFormWrap");
let maxPages=5;
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function token(){return localStorage.getItem("token")||"";}
function pageShareUrl(username){return location.origin+"/page/"+encodeURIComponent(username);}
async function copyPageUrl(url,button){
 try{
  if(navigator.clipboard&&navigator.clipboard.writeText)await navigator.clipboard.writeText(url);
  else{
   const field=el("textarea");field.value=url;field.setAttribute("readonly","");field.style.position="fixed";field.style.opacity="0";document.body.append(field);field.select();
   const copied=document.execCommand("copy");field.remove();if(!copied)throw new Error("Copy unavailable");
  }
  button.textContent="Link copied!";setTimeout(()=>{button.textContent="Copy Page link";},2200);
 }catch(_){notice.textContent="Copy this Page link: "+url;}
}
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

function addOwnerStudio(card,page){
 const tools=el("div",undefined,"studio-actions");
 const insights=el("button","Page Insights","secondary-button");insights.type="button";
 const edit=el("button","Edit Page","secondary-button");edit.type="button";
 const followers=el("button","View followers ("+Number(page.followersCount||0)+")","secondary-button");followers.type="button";
 const blocked=el("button","Blocked users","secondary-button");blocked.type="button";
 const preview=el("a","Public Page preview","studio-link");preview.href="/page/"+encodeURIComponent(page.username);preview.target="_blank";preview.rel="noopener";
 const copyLink=el("button","Copy Page link","secondary-button");copyLink.type="button";
 const shareLink=el("button","Share Page","secondary-button");shareLink.type="button";
 const pageUrl=pageShareUrl(page.username);
 copyLink.addEventListener("click",()=>copyPageUrl(pageUrl,copyLink));
 shareLink.addEventListener("click",async()=>{
  if(navigator.share){try{await navigator.share({title:page.name+" on 2Chat",text:"Visit "+page.name+" on 2Chat",url:pageUrl});}catch(error){if(error.name!=="AbortError")notice.textContent="Could not share this Page.";}}
  else copyPageUrl(pageUrl,shareLink);
 });
 const remove=el("button","Delete Page","danger-button");remove.type="button";
 tools.append(insights,edit,followers,blocked,preview,copyLink,shareLink,remove);card.append(tools);
 edit.addEventListener("click",()=>{
  const old=card.querySelector(".studio-editor");if(old){old.remove();edit.textContent="Edit Page";return;}
  edit.textContent="Close editor";
  const form=el("form",undefined,"studio-editor");
  const fields=[
   ["name","Page name",page.name||"",80],["username","Username",page.username||"",30],
   ["category","Category",page.category||"",60],["description","About / description",page.description||"",2000,"textarea"],
   ["website","Website URL",page.website||"",2048],["contactEmail","Contact email",page.contactEmail||"",254],
   ["phone","Phone",page.phone||"",40],["country","Country",page.country||"",80],
   ["city","City",page.city||"",100],["address","Address",page.address||"",250]
  ];
  const values={};
  fields.forEach(([key,label,value,max,type])=>{
   const wrap=el("div",undefined,"studio-field");const lab=el("label",label);lab.htmlFor="studio_"+key;
   const input=el(type==="textarea"?"textarea":"input");input.id=lab.htmlFor;input.name=key;input.maxLength=max;input.value=value;
   if(type==="textarea")input.rows=4;
   if(key==="username"){input.autocomplete="off";input.addEventListener("input",()=>input.value=input.value.toLowerCase().replace(/\s+/g,""));}
   if(key==="website")input.type="url";if(key==="contactEmail")input.type="email";
   values[key]=input;wrap.append(lab,input);form.append(wrap);
  });
  const social=page.socialLinks||{};
  const socialWrap=el("fieldset",undefined,"studio-social");socialWrap.append(el("legend","Social links"));
  ["facebook","instagram","tiktok","youtube"].forEach(key=>{
   const lab=el("label",key[0].toUpperCase()+key.slice(1));const input=el("input");input.type="url";input.maxLength=2048;input.placeholder="https://…";input.value=social[key]||"";input.dataset.social=key;lab.append(input);socialWrap.append(lab);
  });
  form.append(socialWrap);
  const actionLabel=el("label","Page action button");const action=el("select");action.name="actionButton";
  [["none","No button"],["visit_website","Visit website"],["email","Email"],["call","Call"]].forEach(([value,label])=>{const option=el("option",label);option.value=value;action.append(option);});
  action.value=page.actionButton||"none";actionLabel.append(action);form.append(actionLabel);
  const ownerAssociationLabel=el("label",undefined,"verified-owner-association-setting");
  const ownerAssociation=el("input");ownerAssociation.type="checkbox";ownerAssociation.checked=page.showVerifiedOwnerAssociation===true;
  ownerAssociationLabel.append(ownerAssociation,document.createTextNode(" Show “Managed by a verified 2Chat account” on this Page when my personal badge is active"));
  const ownerAssociationHelp=el("small","This does not verify the Page. The Page must pass its own separate verification review to receive a Page verified badge.");
  form.append(ownerAssociationLabel,ownerAssociationHelp);
  const imageWrap=el("div",undefined,"page-image-fields"),files={},previewUrls=[];
  ["avatar","cover"].forEach(key=>{
   const group=el("div",undefined,"image-field");const label=el("label",key==="avatar"?"Change avatar":"Change banner / cover");
   const input=el("input");input.type="file";input.accept="image/jpeg,image/png,image/webp";input.setAttribute("aria-label",label.textContent);
   const preview=el("img",undefined,"image-preview");preview.alt=label.textContent+" preview";preview.hidden=true;
   input.addEventListener("change",()=>{const file=input.files&&input.files[0];if(!file)return;if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){input.value="";notice.textContent="Choose a JPG, PNG or WEBP image no larger than 5 MB.";return;}if(preview.dataset.objectUrl)URL.revokeObjectURL(preview.dataset.objectUrl);preview.dataset.objectUrl=URL.createObjectURL(file);previewUrls.push(preview.dataset.objectUrl);preview.src=preview.dataset.objectUrl;preview.hidden=false;});
   files[key]=input;group.append(label,input,preview);imageWrap.append(group);
  });
  form.append(imageWrap);
  const actions=el("div",undefined,"form-actions");const save=el("button","Save changes","primary-button");save.type="submit";actions.append(save);form.append(actions);
  form.addEventListener("submit",async event=>{
   event.preventDefault();if(!form.reportValidity())return;
   const payload={};fields.forEach(([key])=>payload[key]=values[key].value.trim());
   payload.socialLinks={};socialWrap.querySelectorAll("input[data-social]").forEach(input=>payload.socialLinks[input.dataset.social]=input.value.trim());
   payload.actionButton=action.value;payload.showVerifiedOwnerAssociation=ownerAssociation.checked;save.disabled=true;notice.textContent="Saving Page details…";
   try{
    await api("/api/pages/"+encodeURIComponent(page.id),{method:"PATCH",body:JSON.stringify(payload)});
    for(const key of ["avatar","cover"]){const file=files[key].files&&files[key].files[0];if(file){const body=new FormData();body.append("image",file);await api("/api/pages/"+encodeURIComponent(page.id)+"/media/"+key,{method:"POST",body});}}
    previewUrls.forEach(url=>URL.revokeObjectURL(url));notice.textContent="Page details updated.";await load();
   }catch(error){notice.textContent=error.message;save.disabled=false;}
  });
  card.append(form);
 });
 insights.addEventListener("click",async()=>{
  const existing=card.querySelector(".page-insights");
  if(existing){existing.remove();insights.textContent="Page Insights";return;}
  insights.disabled=true;insights.textContent="Loading insights…";
  try{
   const data=await api("/api/page-social/"+encodeURIComponent(page.id)+"/insights");
   const m=data.metrics||{};
   const panel=el("section",undefined,"page-insights");
   const heading=el("div",undefined,"insights-heading");heading.append(el("h4","Page Insights"),el("span","All-time totals · follower growth and posts: last 30 days"));
   const grid=el("div",undefined,"insights-grid");
   const cards=[
    ["Followers",m.followers,"+"+Number(m.followersGained30d||0)+" in 30 days"],
    ["Published posts",m.posts,Number(m.postsPublished30d||0)+" in last 30 days"],
    ["Likes",m.likes,"Total reactions on published posts"],
    ["Comments",m.comments,"Visible comments"],
    ["Shares",m.shares,"Total post shares"]
   ];
   cards.forEach(([label,value,note])=>{const item=el("article",undefined,"insight-card");item.append(el("span",label),el("strong",Number(value||0).toLocaleString()),el("small",note));grid.append(item);});
   const foot=el("p","Updated "+new Date(data.generatedAt||Date.now()).toLocaleString(),"insights-updated");
   const close=el("button","Close insights","secondary-button");close.type="button";close.addEventListener("click",()=>{panel.remove();insights.textContent="Page Insights";});
   panel.append(heading,grid,foot,close);card.querySelector(".page-insights")?.remove();card.append(panel);insights.textContent="Hide Insights";
  }catch(error){notice.textContent=error.message;insights.textContent="Page Insights";}
  finally{insights.disabled=false;}
 });
 followers.addEventListener("click",async()=>{
  const existing=card.querySelector(".studio-list");
  if(existing){existing.remove();followers.textContent="View followers ("+Number(page.followersCount||0)+")";return;}
  followers.disabled=true;
  const panel=el("div",undefined,"studio-list");
  const heading=el("h4","Followers ("+Number(page.followersCount||0)+")");
  const list=el("div",undefined,"followers-list");
  const status=el("p","","followers-status");
  const more=el("button","Load more followers","secondary-button");
  more.type="button";
  const pageSize=25;
  const loadedUsers=new Set();
  let totalFollowers=0,loading=false,hasMore=true;
  const updateFollowersView=()=>{
   heading.textContent="Followers ("+totalFollowers+")";
   followers.textContent="View followers ("+totalFollowers+")";
   more.hidden=!hasMore;
   more.disabled=loading;
   more.textContent=loading?"Loading…":"Load more followers";
  };
  const appendFollower=user=>{
   const userId=String(user.id||"");
   if(!userId||loadedUsers.has(userId))return;
   loadedUsers.add(userId);
   const row=el("div",undefined,"blocked-row");
   row.append(el("span",(user.name||"2Chat user")+(user.username?" · @"+user.username:"")));
   const block=el("button","Block","danger-button");
   block.type="button";
   block.addEventListener("click",async()=>{
    block.disabled=true;
    try{
     await api("/api/pages/"+encodeURIComponent(page.id)+"/block/"+encodeURIComponent(userId),{method:"POST",body:JSON.stringify({reason:"Blocked by Page owner"})});
     totalFollowers=Math.max(0,totalFollowers-1);
     page.followersCount=totalFollowers;
     loadedUsers.clear();
     list.replaceChildren();
     hasMore=totalFollowers>0;
     status.textContent="User blocked on this Page only. Refreshing the follower list…";
     updateFollowersView();
     await loadFollowers();
    }catch(error){notice.textContent=error.message;block.disabled=false;}
   });
   row.append(block);
   list.append(row);
  };
  const loadFollowers=async()=>{
   if(loading||!hasMore)return;
   loading=true;status.textContent="Loading followers…";updateFollowersView();
   try{
    const nextPage=Math.floor(loadedUsers.size/pageSize)+1;
    const data=await api("/api/pages/"+encodeURIComponent(page.id)+"/followers?page="+nextPage+"&limit="+pageSize);
    totalFollowers=Number(data.total)||0;
    (data.followers||[]).forEach(appendFollower);
    hasMore=loadedUsers.size<totalFollowers;
    status.textContent=loadedUsers.size
     ? "Showing "+loadedUsers.size+" of "+totalFollowers+" followers."
     : "No followers yet.";
   }catch(error){status.textContent=error.message;notice.textContent=error.message;}
   finally{loading=false;updateFollowersView();}
  };
  more.addEventListener("click",loadFollowers);
  panel.append(heading,list,status,more);
  card.querySelector(".studio-list")?.remove();
  card.append(panel);
  await loadFollowers();
  followers.disabled=false;
 });
 blocked.addEventListener("click",async()=>{
  blocked.disabled=true;try{const data=await api("/api/pages/"+encodeURIComponent(page.id)+"/blocks");const panel=el("div",undefined,"studio-list");panel.append(el("h4","Blocked users"));(data.blockedUsers||[]).forEach(user=>{const row=el("div",undefined,"blocked-row");row.append(el("span",(user.name||"2Chat user")+(user.username?" · @"+user.username:"")));const un=el("button","Unblock","secondary-button");un.type="button";un.addEventListener("click",async()=>{un.disabled=true;try{await api("/api/pages/"+encodeURIComponent(page.id)+"/block/"+encodeURIComponent(user.id),{method:"DELETE"});row.remove();notice.textContent="User unblocked on this Page.";}catch(error){notice.textContent=error.message;un.disabled=false;}});row.append(un);panel.append(row);});if(!data.blockedUsers.length)panel.append(el("p","No users are blocked on this Page."));card.querySelector(".studio-list")?.remove();card.append(panel);}catch(error){notice.textContent=error.message;}finally{blocked.disabled=false;}
 });
 remove.addEventListener("click",async()=>{
  const confirmation=prompt('To permanently remove this Page from your active Pages, type its username: '+page.username);
  if(confirmation!==page.username)return;
  remove.disabled=true;try{await api("/api/pages/"+encodeURIComponent(page.id),{method:"DELETE"});notice.textContent="Page deleted.";await load();}catch(error){notice.textContent=error.message;remove.disabled=false;}
 });
}

function addApplicationForm(card,page,options={}){
 const form=el("form",undefined,"apply-form");
 const reasonLabel=el("label","Why should this Page receive verification?");const reason=el("textarea");reason.required=true;reason.minLength=20;reason.maxLength=1000;reason.placeholder="Explain what this Page represents and why it should be verified (at least 20 characters).";
 const linksLabel=el("label","Proof links (required for paid verification; up to 5)");
 const linksWrap=el("div");const inputs=[];
 for(let i=0;i<5;i++){const input=el("input");input.type="url";input.placeholder="https://…";input.maxLength=2048;input.setAttribute("aria-label","Supporting link "+(i+1));inputs.push(input);linksWrap.append(input);}
 const help=el("small","Provide an official website or public social profile that supports this Page’s identity. Free applications go to Admin review. Paid applications are automatically approved after Paystack confirms payment and proof links are submitted.");
 const freeButton=el("button",options.renewal?"Free review is unavailable for renewals":"Free — Submit for Admin review");freeButton.type="submit";freeButton.disabled=!!options.renewal;
 const paidButton=el("button","Paid — ₦3,000 / 30 days","paid-verification-button");paidButton.type="button";
 const localPrice=el("small","International estimate shown when available; checkout is charged in NGN.","twochat-currency-note");localPrice.dataset.ngnPrice="3000";
 form.append(reasonLabel,reason,linksLabel,linksWrap,help,freeButton,paidButton,localPrice);
 form.addEventListener("submit",async event=>{
  event.preventDefault();if(options.renewal||!form.reportValidity())return;
  const publicLinks=inputs.map(input=>input.value.trim()).filter(Boolean);
  freeButton.disabled=true;paidButton.disabled=true;notice.textContent="Submitting free application for Admin review…";
  try{
   await api("/api/pages/"+encodeURIComponent(page.id)+"/verification/apply",{method:"POST",body:JSON.stringify({reason:reason.value.trim(),publicLinks})});
   notice.textContent="Your free Page verification request has been submitted for Admin review.";
   await load();
  }catch(error){notice.textContent=error.message;freeButton.disabled=false;paidButton.disabled=false;}
 });
 paidButton.addEventListener("click",async()=>{
  if(!form.reportValidity())return;
  const publicLinks=inputs.map(input=>input.value.trim()).filter(Boolean);
  if(!publicLinks.length){notice.textContent="Add at least one public proof link before paying.";inputs[0].focus();return;}
  freeButton.disabled=true;paidButton.disabled=true;notice.textContent="Preparing secure Paystack checkout in NGN…";
  try{
   const data=await api("/api/pages/"+encodeURIComponent(page.id)+"/verification/payments/initialize",{method:"POST",body:JSON.stringify({reason:reason.value.trim(),publicLinks})});
   if(!data.payment||!data.payment.authorizationUrl)throw new Error("Paystack checkout link was not returned.");
   location.href=data.payment.authorizationUrl;
  }catch(error){notice.textContent=error.message;freeButton.disabled=false;paidButton.disabled=false;}
 });
 card.append(form);
}
async function load(){
 root.textContent="Loading…";notice.textContent="";
 try{
  const params=new URLSearchParams(location.search);
  const reference=params.get("reference")||params.get("trxref");
  if(reference){
   notice.textContent="Confirming your Page verification payment in NGN…";
   const result=await api("/api/pages/verification/payments/verify",{method:"POST",body:JSON.stringify({reference})});
   notice.textContent=result.message||"Page verification payment confirmed.";
   history.replaceState({},document.title,location.pathname);
  }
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
   const expired=page.verificationStatus==="approved"&&page.verificationExpiresAt&&new Date(page.verificationExpiresAt)<=new Date();
   const status=page.pageStatus==="suspended"?"Page suspended":expired?"verification expired":page.verificationStatus||"not_applied";
   const badge=el("span",status.replace("_"," "),"status "+(page.verificationStatus||""));
   if(page.pageStatus==="suspended")badge.className="status suspended";
   if(expired)badge.className="status rejected";
   card.append(badge);
   if(page.verificationStatus==="pending")card.append(el("p","Your request is waiting for the 2Chat review team."));
   if(page.verificationStatus==="approved"&&!expired)card.append(el("p",page.verificationExpiresAt?"This Page is verified until "+new Date(page.verificationExpiresAt).toLocaleDateString()+".":"This Page has been verified."));
   if(expired)card.append(el("p","Your paid Page verification has expired. Submit proof links and renew for ₦3,000 / 30 days."));
   if(page.verificationStatus==="rejected"){
    card.append(el("p","Your previous request was not approved."));
    if(page.verificationReviewNote)card.append(el("p","Review note: "+page.verificationReviewNote,"review-note"));
   }
   if(page.pageStatus==="active")addOwnerStudio(card,page);
   if(page.pageStatus!=="active")card.append(el("p","Only active Pages can apply for verification."));
   else if(["not_applied","rejected"].includes(page.verificationStatus||"not_applied"))addApplicationForm(card,page);
   else if(expired)addApplicationForm(card,page,{renewal:true});
   root.append(card);
  });
  notice.textContent="Your Page verification status is shown below.";
 }catch(error){root.textContent=error.message;notice.textContent="";}
}
load();
})();
