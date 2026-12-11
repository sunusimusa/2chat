(function(){
"use strict";
const grid=document.getElementById("pageGrid"),status=document.getElementById("status"),search=document.getElementById("pageSearch"),clear=document.getElementById("clearSearch"),loadMore=document.getElementById("loadMore"),categories=document.getElementById("categories"),title=document.getElementById("resultsTitle"),meta=document.getElementById("resultsMeta");
let query="",category="All",page=1,totalPages=1,loading=false,debounce=null;
const token=()=>localStorage.getItem("token")||"";
function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function safeImage(url){return typeof url==="string"&&/^https:\/\//i.test(url)?url:"";}
function card(item){
 const profileUrl="/pages/view.html?username="+encodeURIComponent(item.username);
 const article=node("article",undefined,"page-card");
 article.setAttribute("role","link");
 article.setAttribute("tabindex","0");
 article.setAttribute("aria-label","Open "+item.name+" Page profile");
 article.addEventListener("click",event=>{
  if(event.target.closest("button,a"))return;
  location.href=profileUrl;
 });
 article.addEventListener("keydown",event=>{
  if(event.target!==article)return;
  if(event.key==="Enter"||event.key===" "){event.preventDefault();location.href=profileUrl;}
 });
 const cover=node("div",undefined,"page-cover");const coverUrl=safeImage(item.cover);if(coverUrl)cover.style.backgroundImage="url("+JSON.stringify(coverUrl)+")";
 const body=node("div",undefined,"page-card-body");
 const open=node("div",undefined,"page-open");
 const avatarUrl=safeImage(item.avatar);let avatar;
 if(avatarUrl){avatar=node("img",undefined,"page-avatar");avatar.src=avatarUrl;avatar.alt="";avatar.loading="lazy";}
 else{avatar=node("span",(item.name||"P").trim().charAt(0).toUpperCase(),"page-avatar page-avatar-fallback");}
 const name=node("h3",item.name,"page-name");const handle=node("span","@"+item.username,"page-handle");
 open.append(avatar,name,handle);
 const categoryTag=node("span",item.category||"Page","page-category");
 const desc=node("p",item.description||"Discover what this Page shares.","page-description");
 const footer=node("div",undefined,"page-card-footer");
 const followers=node("span",Number(item.followersCount||0).toLocaleString()+" followers","followers");
 const follow=node("button",item.isFollowing?"Following":"Follow","follow-btn"+(item.isFollowing?" following":""));follow.type="button";
 follow.addEventListener("click",async(event)=>{
  event.stopPropagation();
  if(!token()){location.href="/login.html";return;}
  follow.disabled=true;
  try{
   const response=await fetch("/api/pages/"+encodeURIComponent(item.id)+"/follow",{method:item.isFollowing?"DELETE":"POST",headers:{Authorization:"Bearer "+token()}});
   const data=await response.json();if(!response.ok||!data.success)throw new Error(data.message||"Could not update follow status.");
   item.isFollowing=!item.isFollowing;follow.textContent=item.isFollowing?"Following":"Follow";follow.classList.toggle("following",item.isFollowing);
   item.followersCount=Math.max(0,Number(item.followersCount||0)+(item.isFollowing?1:-1));followers.textContent=item.followersCount.toLocaleString()+" followers";
  }catch(error){status.textContent=error.message;}finally{follow.disabled=false;}
 });
 footer.append(followers,follow);body.append(open,categoryTag,desc,footer);article.append(cover,body);return article;
}
async function load(reset){
 if(loading)return;loading=true;status.textContent="Loading Pages…";loadMore.disabled=true;
 if(reset){page=1;grid.replaceChildren();}
 try{
  const params=new URLSearchParams({page:String(page),limit:"12"});if(query)params.set("q",query);if(category!=="All")params.set("category",category);
  const headers=token()?{Authorization:"Bearer "+token()}: {};
  const response=await fetch("/api/pages/discover?"+params.toString(),{headers});const data=await response.json();
  if(!response.ok||!data.success)throw new Error(data.message||"Could not load Pages.");
  const items=Array.isArray(data.pages)?data.pages:[];
  items.forEach(item=>grid.append(card(item)));
  totalPages=Number(data.pagination?.pages||0);
  title.textContent=query?"Search results":category==="All"?"Popular Pages":category+" Pages";
  const total=Number(data.pagination?.total||0);meta.textContent=total.toLocaleString()+" active "+(total===1?"Page":"Pages");
  status.textContent=items.length||page>1?"":"No Pages found. Try another search or category.";
  loadMore.hidden=page>=totalPages||totalPages===0;
  if(page===1&&!items.length)grid.append(node("div","No Pages found yet. Try a different search.","empty"));
 }catch(error){status.textContent=error.message;}
 finally{loading=false;loadMore.disabled=false;}
}
search.addEventListener("input",()=>{query=search.value.trim();clear.hidden=!query;clearTimeout(debounce);debounce=setTimeout(()=>load(true),250);});
clear.addEventListener("click",()=>{search.value="";query="";clear.hidden=true;load(true);});
categories.addEventListener("click",event=>{const button=event.target.closest("button[data-category]");if(!button)return;category=button.dataset.category;categories.querySelectorAll("button").forEach(item=>item.classList.toggle("active",item===button));load(true);});
loadMore.addEventListener("click",()=>{if(page<totalPages){page+=1;load(false);}});
load(true);
})();