(async function(){
"use strict";
const root=document.getElementById("pageView");
const username=new URLSearchParams(location.search).get("username");
if(!username){root.textContent="Page username is missing.";return;}
try{
 const response=await fetch("/api/pages/username/"+encodeURIComponent(username));
 const data=await response.json();
 if(!response.ok||!data.success||!data.page)throw new Error(data.message||"Page not found.");
 const p=data.page;\n const safeUrl=value=>typeof value==="string"&&/^https?:\\/\\//i.test(value)?value:"";
 const card=document.createElement("article");card.className="page";
 const cover=document.createElement("img");cover.className="cover";cover.alt="Page cover";if(p.cover)cover.src=p.cover;else cover.hidden=true;
 const body=document.createElement("section");body.className="body";
 const avatar=document.createElement("img");avatar.className="avatar";avatar.alt="Page avatar";if(p.avatar)avatar.src=p.avatar;else avatar.hidden=true;
 const name=document.createElement("h1");name.className="name";name.textContent=p.name;
 const handle=document.createElement("p");handle.className="muted";handle.textContent="@"+p.username+" · "+(p.category||"Page");
 const followers=document.createElement("p");followers.className="muted";followers.textContent=Number(p.followersCount||0)+" followers";
 const description=document.createElement("p");description.className="description";description.textContent=p.description||"";
 body.append(avatar,name,handle,followers,description);
 const contact=document.createElement("div");contact.className="links";
 if(safeUrl(p.website)){const a=document.createElement("a");a.href=safeUrl(p.website);a.target="_blank";a.rel="noopener noreferrer";a.textContent="Website";contact.append(a);}
 if(p.contactEmail){const a=document.createElement("a");a.href="mailto:"+p.contactEmail;a.textContent=p.contactEmail;contact.append(a);}
 if(p.phone){const a=document.createElement("a");a.href="tel:"+p.phone;a.textContent=p.phone;contact.append(a);}
 const locationText=[p.city,p.country,p.address].filter(Boolean).join(", ");if(locationText){const span=document.createElement("span");span.className="muted";span.textContent=locationText;contact.append(span);}
 body.append(contact);
 const socials=document.createElement("div");socials.className="social";
 Object.entries(p.socialLinks||{}).forEach(([key,url])=>{if(!safeUrl(url))return;const a=document.createElement("a");a.href=safeUrl(url);a.target="_blank";a.rel="noopener noreferrer";a.textContent=key[0].toUpperCase()+key.slice(1);socials.append(a);});
 body.append(socials);
 const action=p.actionButton;
 if(action&&action!=="none"){
  let href="",label="";
  if(action==="visit_website"&&safeUrl(p.website)){href=safeUrl(p.website);label="Visit website";}
  if(action==="email"&&p.contactEmail){href="mailto:"+p.contactEmail;label="Email";}
  if(action==="call"&&p.phone){href="tel:"+p.phone;label="Call";}
  if(href){const a=document.createElement("a");a.className="action";a.href=href;a.textContent=label;if(/^https?:/.test(href)){a.target="_blank";a.rel="noopener noreferrer";}body.append(a);}
 }
 card.append(cover,body);root.replaceChildren(card);
}catch(error){const message=document.createElement("p");message.className="error";message.textContent=error.message;root.replaceChildren(message);}
})();