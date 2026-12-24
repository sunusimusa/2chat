const user=JSON.parse(localStorage.getItem("user")||"null"),initialId=new URLSearchParams(location.search).get("id"),DURATION=5000;let queue=[],idx=0,elapsed=0,last=0,frame=null,paused=false,loaded=false;const bar=document.querySelector(".progress"),viewer=document.querySelector(".viewer"),reply=document.getElementById("reply"),video=document.getElementById("statusVideo");
async function loadQueue(){try{if(!initialId)throw Error("Status ID is missing");let [a,b]=await Promise.all([fetch("/api/status/view/"+encodeURIComponent(initialId)),fetch("/api/status/all")]),one=await a.json(),all=await b.json();if(!one.success||!one.status)throw Error(one.message||"Status not found");const statuses=(all.statuses||[]).filter(s=>s&&s._id&&s.username);const groups=new Map();statuses.forEach(s=>{if(!groups.has(s.username))groups.set(s.username,[]);groups.get(s.username).push(s)});for(const items of groups.values())items.sort((x,y)=>new Date(x.createdAt)-new Date(y.createdAt));const owner=one.status.username;const ownerItems=groups.get(owner)||[one.status];let start=ownerItems.findIndex(s=>String(s._id)===String(initialId));if(start<0){ownerItems.push(one.status);ownerItems.sort((x,y)=>new Date(x.createdAt)-new Date(y.createdAt));start=ownerItems.findIndex(s=>String(s._id)===String(initialId));}const ordered=[...ownerItems.slice(start)];const otherGroups=Array.from(groups.entries()).filter(([name])=>name!==owner).sort((a,b)=>new Date(b[1][b[1].length-1].createdAt)-new Date(a[1][a[1].length-1].createdAt));otherGroups.forEach(([,items])=>ordered.push(...items));queue=ordered;bar.innerHTML="";queue.forEach(()=>{let seg=document.createElement("div");seg.className="progress-segment";seg.innerHTML="<span></span>";bar.appendChild(seg)});show()}catch(e){alert(e.message||"Unable to open status");history.back()}}
async function show(){if(idx>=queue.length){history.back();return}pause();video.pause();video.removeAttribute("src");video.load();elapsed=0;paused=false;loaded=false;let s=queue[idx];activeStatus=s;bar.querySelectorAll("span").forEach((x,i)=>x.style.width=i<idx?"100%":"0%");document.getElementById("avatar").src=s.avatar||"/images/default.png";document.getElementById("username").textContent=s.username||"User";document.getElementById("time").textContent=new Date(s.createdAt).toLocaleString();let img=document.getElementById("statusImage"),txt=document.getElementById("statusText");img.style.display="none";txt.style.display="none";video.style.display="none";if(s.mediaType==="video"&&s.media){video.src=s.media;video.style.display="block";video.onplay=resume;video.onpause=pause;video.onended=next}else if(s.mediaType==="text"||(!s.media&&s.text)){txt.textContent=s.text||"";txt.style.background=s.background||"linear-gradient(145deg,#1768d8,#753bd1)";txt.style.display="flex"}else if(s.media){img.src=s.media;img.style.display="block"}else{return next()}let vr=await fetch("/api/status/view/"+encodeURIComponent(s._id),{method:"PUT",headers:{"Content-Type":"application/json","Authorization":"Bearer "+(localStorage.getItem("token")||"")}}),vd=await vr.json(),n=Number(vd.views??s.views?.length??0);document.getElementById("viewCount").textContent=n+" "+(n===1?"view":"views");loaded=true;if(s.mediaType!=="video")start()}
function start(){if(!loaded||frame!==null||paused)return;last=performance.now();frame=requestAnimationFrame(tick)}function tick(t){if(paused){frame=null;return}elapsed+=t-last;last=t;let b=bar.children[idx]?.firstElementChild;if(b)b.style.width=Math.min(100,elapsed/DURATION*100)+"%";if(elapsed>=DURATION){frame=null;return next()}frame=requestAnimationFrame(tick)}function pause(){paused=true;if(frame!==null){cancelAnimationFrame(frame);frame=null}}function resume(){if(!loaded||!paused)return;paused=false;last=performance.now();frame=requestAnimationFrame(tick)}function next(){pause();if(!video.paused)video.pause();idx++;show()}
function prev(){if(idx<=0)return;pause();idx--;show()}
let pressX=0,pressY=0,pressAt=0,wasVideoPlaying=false,holdTimer=null,holdTriggered=false;
const textPanel=document.getElementById("statusText");
function storyPointerDown(e){
 if(e.target.closest(".bottom,.top,.status-view-count"))return;
 pressX=e.clientX;pressY=e.clientY;pressAt=performance.now();holdTriggered=false;
 wasVideoPlaying=video&&!video.paused;
 holdTimer=setTimeout(()=>{holdTriggered=true;pause();if(wasVideoPlaying)video.pause();},220);
}
function storyPointerUp(e){
 if(e.target.closest(".bottom,.top,.status-view-count"))return;
 keepStatusPaused=false;
 if(holdTimer){clearTimeout(holdTimer);holdTimer=null;}
 const dx=e.clientX-pressX,dy=e.clientY-pressY;
 if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)){dx<0?next():prev();return;}
 if(holdTriggered){if(wasVideoPlaying&&video)video.play().catch(()=>{});else resume();return;}
 const rect=(e.currentTarget||viewer).getBoundingClientRect(),x=e.clientX-rect.left;
 if(x<rect.width*.38){prev();return;}
 if(x>rect.width*.62){next();return;}
 if(wasVideoPlaying&&video)video.play().catch(()=>{});else resume();
}
function storyPointerCancel(){if(holdTimer){clearTimeout(holdTimer);holdTimer=null;}if(holdTriggered){if(wasVideoPlaying&&video)video.play().catch(()=>{});else resume();}}
[viewer,textPanel].forEach(el=>{el.addEventListener("pointerdown",storyPointerDown);el.addEventListener("pointerup",storyPointerUp);el.addEventListener("pointercancel",storyPointerCancel);});
reply.addEventListener("focus",()=>{pause();if(video&&!video.paused)video.pause();});
let keepStatusPaused=false;
reply.addEventListener("blur",()=>{if(keepStatusPaused)return;if(video&&video.currentSrc&&video.paused)video.play().catch(()=>{});else resume();});
document.addEventListener("visibilitychange",()=>{if(document.hidden||keepStatusPaused){pause();if(video&&!video.paused)video.pause();}else if(document.activeElement!==reply){if(video&&video.currentSrc&&video.paused)video.play().catch(()=>{});else resume();}});
let activeStatus=null;
async function replyStatus(){
 const text=reply.value.trim();
 if(!text)return;
 if(!user||!localStorage.getItem("token")){alert("Please log in to reply.");return;}
 if(!activeStatus||!activeStatus.username){alert("Status information is not ready. Please try again.");return;}
 const button=document.querySelector(".send-reply-btn");
 const statusPreview=activeStatus.text?activeStatus.text:(activeStatus.mediaType==="video"?"Video status":"Photo status");
 if(button)button.disabled=true;
 try{
  const response=await fetch("/api/messages/send",{
   method:"POST",
   headers:{"Content-Type":"application/json","Authorization":"Bearer "+localStorage.getItem("token")},
   body:JSON.stringify({
    receiver:activeStatus.username,
    text,
    replyType:"status",
    replyStatusId:activeStatus._id,
    replyUser:activeStatus.username,
    replyText:"Status: "+statusPreview
   })
  });
  const data=await response.json();
  if(!response.ok||!data.success){alert(data.message||"Could not send status reply.");return;}
  const socket=window.twoChatCallSocket;
  if(socket){
   const emitMessage=()=>socket.emit("newMessage",data.message);
   if(socket.connected)emitMessage();else socket.once("connect",emitMessage);
  }
  keepStatusPaused=true;
  pause();
  if(video&&!video.paused)video.pause();
  reply.value="";
  reply.blur();
  alert("Status reply sent. Tap the status to continue.");
 }catch(error){console.error("STATUS REPLY ERROR:",error);alert("Network error. Could not send status reply.");}
 finally{if(button)button.disabled=false;}
}
loadQueue();