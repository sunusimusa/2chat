(function(){
"use strict";
const grid=document.getElementById("pageGrid"),postFeed=document.getElementById("pagePostFeed"),status=document.getElementById("status"),search=document.getElementById("pageSearch"),clear=document.getElementById("clearSearch"),loadMore=document.getElementById("loadMore"),categories=document.getElementById("categories"),title=document.getElementById("resultsTitle"),meta=document.getElementById("resultsMeta"),viewTabs=document.querySelector(".directory-tabs");
let query="",category="All",page=1,totalPages=1,loading=false,debounce=null,view="pages",feedPage=1,feedPages=1,feedLoading=false;
const token=()=>localStorage.getItem("token")||"";
function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function safeImage(url){return typeof url==="string"&&/^https:\/\//i.test(url)?url:"";}
function card(item){
 const profileUrl="/page/"+encodeURIComponent(item.username);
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
 const nameRow=node("div",undefined,"page-name-row");const name=node("h3",item.name,"page-name");nameRow.append(name);if(item.pageVerified===true){const badge=node("span","✓","page-verified-badge");badge.setAttribute("role","img");badge.setAttribute("aria-label","Verified Page");badge.title="Verified Page";nameRow.append(badge);}const handle=node("span","@"+item.username,"page-handle");
 open.append(avatar,nameRow,handle);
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
function renderPagePost(post){
 const card=node("article",undefined,"directory-post");
 const head=node("div",undefined,"directory-post-head");
 const identity=node("a",undefined,"directory-post-identity");identity.href="/page/"+encodeURIComponent(post.page.username);
 const avatarUrl=safeImage(post.page.avatar);
 if(avatarUrl){const avatar=node("img",undefined,"directory-post-avatar");avatar.src=avatarUrl;avatar.alt="";avatar.loading="lazy";identity.append(avatar);}
 else identity.append(node("span",(post.page.name||"P").charAt(0).toUpperCase(),"directory-post-avatar directory-post-avatar-fallback"));
 const name=node("strong",post.page.name+(post.page.verifiedBadgeActive?" ✓":""));
 identity.append(name,node("small","@"+post.page.username+" · "+new Date(post.createdAt).toLocaleString()));
 head.append(identity);card.append(head);
 if(post.text)card.append(node("p",post.text,"directory-post-text"));
 if(post.mediaType==="image"&&safeImage(post.mediaUrl)){const img=node("img",undefined,"directory-post-media");img.src=post.mediaUrl;img.alt="Page post photo";img.loading="lazy";card.append(img);}
 if(post.mediaType==="video"&&safeImage(post.mediaUrl)){const video=node("video",undefined,"directory-post-media");video.src=post.mediaUrl;video.controls=true;video.playsInline=true;video.preload="metadata";card.append(video);}
 const stats=node("div",undefined,"directory-post-stats");stats.textContent=Number(post.likesCount||0).toLocaleString()+" likes · "+Number(post.commentCount||0)+" comments · "+Number(post.shareCount||0)+" shares";card.append(stats);
 const actions=node("div",undefined,"directory-post-actions");
 const like=node("button",post.likedByMe?"♥ Liked":"♡ Like","directory-post-action");like.type="button";
 like.addEventListener("click",async()=>{if(!token()){location.href="/login.html";return;}like.disabled=true;try{const response=await fetch("/api/page-social/posts/"+encodeURIComponent(post.id)+"/like",{method:"POST",headers:{Authorization:"Bearer "+token()}});const data=await response.json();if(!response.ok||!data.success)throw new Error(data.message||"Could not react.");post.likedByMe=data.liked;post.likesCount=data.likesCount;like.textContent=post.likedByMe?"♥ Liked":"♡ Like";stats.textContent=Number(post.likesCount||0).toLocaleString()+" likes · "+Number(post.commentCount||0)+" comments · "+Number(post.shareCount||0)+" shares";}catch(error){status.textContent=error.message;}finally{like.disabled=false;}});
 const open=node("a","View Page","directory-post-action");open.href="/page/"+encodeURIComponent(post.page.username);
 const share=node("button","↗ Share","directory-post-action");share.type="button";share.addEventListener("click",async()=>{try{const response=await fetch("/api/page-social/posts/"+encodeURIComponent(post.id)+"/share",{method:"POST"});const data=await response.json();if(!response.ok||!data.success)throw new Error(data.message||"Could not share.");const url=new URL(data.shareUrl,location.origin).href;if(navigator.share)await navigator.share({title:post.page.name+" on 2Chat",text:post.text||"View this Page post",url});else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);status.textContent="Post link copied.";}}catch(error){if(error.name!=="AbortError")status.textContent=error.message;}});
 actions.append(like,open,share);card.append(actions);return card;
}
async function loadFeed(reset){
 if(feedLoading)return;feedLoading=true;loadMore.disabled=true;status.textContent="Loading Page posts and videos…";
 if(reset){feedPage=1;postFeed.replaceChildren();}
 try{
  const response=await fetch("/api/page-social/feed?page="+feedPage+"&limit=12",{headers:token()?{Authorization:"Bearer "+token()}:{}});
  const data=await response.json();if(!response.ok||!data.success)throw new Error(data.message||"Could not load Page feed.");
  const items=Array.isArray(data.posts)?data.posts:[];
  items.forEach(post=>postFeed.append(renderPagePost(post)));
  feedPages=Number(data.pagination?.pages||0);
  const total=Number(data.pagination?.total||0);title.textContent="Posts from 2Chat Pages";meta.textContent=total.toLocaleString()+" public posts";
  status.textContent=items.length?"":"No Page posts or videos have been published yet.";
  loadMore.hidden=feedPage>=feedPages||feedPages===0;
  if(reset&&!items.length)postFeed.append(node("div","No Page posts or videos yet. Visit Explore Pages again later.","empty"));
 }catch(error){status.textContent=error.message;}
 finally{feedLoading=false;loadMore.disabled=false;}
}
viewTabs?.addEventListener("click",event=>{
 const button=event.target.closest("button[data-view]");if(!button)return;
 view=button.dataset.view;
 viewTabs.querySelectorAll("button").forEach(item=>item.classList.toggle("active",item===button));
 const isPosts=view==="posts";grid.hidden=isPosts;postFeed.hidden=!isPosts;categories.hidden=isPosts;search.disabled=isPosts;clear.hidden=isPosts||!query;
 if(isPosts){title.textContent="Posts from 2Chat Pages";loadMore.textContent="Load more posts";loadFeed(true);}
 else{title.textContent=query?"Search results":"Popular Pages";loadMore.textContent="Load more Pages";load(true);}
});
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
loadMore.addEventListener("click",()=>{if(view==="posts"){if(feedPage<feedPages){feedPage+=1;loadFeed(false);}}else if(page<totalPages){page+=1;load(false);}});
load(true);
})();