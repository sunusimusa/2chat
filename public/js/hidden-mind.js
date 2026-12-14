"use strict";
(() => {
 const $ = id => document.getElementById(id);
 const state = { token: localStorage.getItem("hmGuestToken") || localStorage.getItem("token") || "", guestToken: localStorage.getItem("hmGuestToken") || "", guestId: localStorage.getItem("hmGuestId") || "", challenge: null, status: null, sequence: [], rotationX: -18, rotationY: 28, shareUrl: "" };
 const auth = () => state.token ? { Authorization: "Bearer " + state.token } : {};
 async function api(path, options={}) {
   const response = await fetch("/api/hidden-mind" + path, { ...options, headers: { "Content-Type":"application/json", ...auth(), ...(options.headers||{}) } });
   const data = await response.json().catch(() => ({}));
   if (!response.ok) { const error = new Error(data.message || "Request failed"); error.data=data; throw error; }
   return data;
 }
 function show(id) { ["intro","game","successOverlay","registerOverlay","cooldownOverlay"].forEach(key => $(key).hidden = key !== id); }
 let cooldownInterval=null;
 function startCooldown(until){if(cooldownInterval)clearInterval(cooldownInterval);const tick=()=>{const ms=Math.max(0,new Date(until).getTime()-Date.now());const total=Math.ceil(ms/1000);$("cooldownTimer").textContent=String(Math.floor(total/60)).padStart(2,"0")+":"+String(total%60).padStart(2,"0");if(ms<=0){clearInterval(cooldownInterval);cooldownInterval=null;$("cooldownText").textContent="The vault is ready. You may try again.";}};tick();cooldownInterval=setInterval(tick,1000);}
 function updateStatus() {
   const s=state.status; if(!s)return;
   $("score").textContent=s.score; $("progressLabel").textContent=Math.min(s.currentBox,30)+" / 30";
   $("progressBar").style.width=(Math.min(s.currentBox-1,30)/30*100)+"%";
   $("vaultLabel").textContent="VAULT "+String(Math.min(s.currentBox,30)).padStart(2,"0");
   $("difficultyLabel").textContent=s.currentBox===1?"TUTORIAL":s.currentBox<=6?"LEVEL "+s.currentBox+" · SIMPLE":s.currentBox<=12?"LEVEL "+s.currentBox+" · ADVANCED":s.currentBox<=18?"LEVEL "+s.currentBox+" · EXPERT":s.currentBox<=24?"LEVEL "+s.currentBox+" · MASTER":"LEVEL "+s.currentBox+" · LEGEND";
   $("vaultGrid").innerHTML=Array.from({length:30},(_,i)=>{const n=i+1,done=s.completedBoxes.includes(n),active=n===s.currentBox;return active ? '<button type="button" class="hm-vault-tile active" data-current-vault="true" aria-label="Go to current vault '+n+'"><b>'+String(n).padStart(2,"0")+'</b>VAULT</button>' : '<div class="hm-vault-tile '+(done?"done":"locked")+'" aria-label="Vault '+n+(done?" completed":" locked")+'"><b>'+(done?"✓":String(n).padStart(2,"0"))+'</b>VAULT</div>';}).join("");
   const currentTile=document.querySelector("[data-current-vault]"); if(currentTile) currentTile.addEventListener("click",()=> { $("lockPanel").scrollIntoView({behavior:"smooth",block:"center"}); $("answerInput").focus({preventScroll:true}); });
 }
 function renderChallenge(c) {
   state.challenge=c; state.sequence=[]; state.rotationX=-18; state.rotationY=28; $("vault").className="hm-vault hm-style-"+c.box; $("vault").style.transform="rotateX(-18deg) rotateY(28deg)"; $("answerInput").value=""; $("equation").textContent=c.expression;
   $("faceNumber").textContent=c.faceNumber; $("lockNumber").textContent=c.lockNumber; $("sequenceCount").textContent="0 / "+c.rotationCount+" ROTATIONS";
   const faceIndexes={front:0,right:1,back:2,left:3,top:4,bottom:5};
   c.clues.forEach(clue=>{const el=$("mark"+faceIndexes[clue.side]);if(el)el.textContent=({up:"↑",down:"↓",left:"←",right:"→"}[clue.direction]||clue.mark)+" "+clue.mark;});
   $("sequencePreview").textContent="Follow the direction clues on the vault. Your moves are counted automatically.";
   $("submitBtn").disabled=false; $("submitBtn").textContent="TEST THE LOCK";
   $("gameMessage").textContent="";
   updateStatus();
 }
 function rotate(direction) {
   const turns={up:[-90,0],down:[90,0],left:[0,-90],right:[0,90]};
   const delta=turns[direction];if(!delta)return;
   state.rotationX+=delta[0];state.rotationY+=delta[1];
   $("vault").style.transform="rotateX("+state.rotationX+"deg) rotateY("+state.rotationY+"deg)";
   if(state.sequence.length>=state.challenge.rotationCount){ $("gameMessage").textContent="All required moves are entered. Test the lock."; return; }
   state.sequence.push(direction);
   $("sequenceCount").textContent=state.sequence.length+" / "+state.challenge.rotationCount+" ROTATIONS";
   $("sequencePreview").textContent=state.sequence.length===state.challenge.rotationCount ? "All moves entered. You can test the lock." : "Move recorded. Continue following the face clues.";
 }
 document.querySelectorAll("[data-turn]").forEach(btn=>btn.addEventListener("click",()=>rotate(btn.dataset.turn)));
 $("resetRotations").addEventListener("click",()=>{
   state.sequence=[];
   state.rotationX=-18;
   state.rotationY=28;
   $("vault").style.transform="rotateX(-18deg) rotateY(28deg)";
   $("sequenceCount").textContent="0 / "+state.challenge.rotationCount+" ROTATIONS";
   $("sequencePreview").textContent="Follow the direction clues on the vault. Your moves are counted automatically.";
 });
 let touch=null;
 $("vaultWrap").addEventListener("touchstart",e=>{const t=e.touches[0];touch=[t.clientX,t.clientY];},{passive:true});
 $("vaultWrap").addEventListener("touchend",e=>{if(!touch)return;const t=e.changedTouches[0],dx=t.clientX-touch[0],dy=t.clientY-touch[1];touch=null;if(Math.max(Math.abs(dx),Math.abs(dy))<22)return;rotate(Math.abs(dx)>Math.abs(dy)?(dx>0?"right":"left"):(dy>0?"down":"up"));},{passive:true});
 $("vaultWrap").addEventListener("wheel",e=>{e.preventDefault();rotate(Math.abs(e.deltaX)>Math.abs(e.deltaY)?(e.deltaX>0?"right":"left"):(e.deltaY>0?"down":"up"));},{passive:false});
 async function start() {
   try {
     let data;
     if(state.guestToken){state.token=state.guestToken;data=await api("/session");}
     else if(localStorage.getItem("token")){state.token=localStorage.getItem("token");data=await api("/start",{method:"POST"});}
     else {state.token="";data=await api("/start",{method:"POST"});}
     if(data.token){state.guestToken=data.token;state.token=data.token;localStorage.setItem("hmGuestToken",data.token);const payload=JSON.parse(atob(data.token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));state.guestId=payload.guestId;localStorage.setItem("hmGuestId",state.guestId);}
     state.status=data.status;if(!data.challenge){show("intro");$("intro").querySelector("h2").textContent="All 30 vaults opened";$("startBtn").hidden=true;return;}renderChallenge(data.challenge);show("game");
     if(state.status.registrationRequired)show("registerOverlay");
   } catch(e) { $("gameMessage").textContent=e.message; }
 }
 document.querySelector(".hm-back").addEventListener("click",async event=>{event.preventDefault();try{await api("/exit",{method:"POST"});}catch(error){$("gameMessage").textContent="Could not confirm save status. Your last server-saved progress remains available.";return;}location.href="/home.html";});
 $("startBtn").addEventListener("click",start);
 $("submitBtn").addEventListener("click",async()=>{
   if(!state.challenge || !Number.isInteger(state.challenge.rotationCount) || state.challenge.rotationCount<3){$("gameMessage").textContent="This vault challenge needs to refresh. Reload the game to continue.";return;}
   if(!$("answerInput").value.trim()){ $("gameMessage").textContent="Enter the math answer before testing the lock."; $("answerInput").focus(); return; }
   if(state.sequence.length!==state.challenge.rotationCount){ $("gameMessage").textContent="You need exactly "+state.challenge.rotationCount+" rotations. You have entered "+state.sequence.length+"."; return; }
   const submitButton=$("submitBtn"); submitButton.disabled=true; submitButton.textContent="CHECKING LOCK…";
   try {
     const data=await api("/submit",{method:"POST",body:JSON.stringify({challengeId:state.challenge.id,answer:$("answerInput").value,rotationSequence:state.sequence})});
     state.status.score=data.totalScore;state.status.currentBox=data.nextBox||31;state.status.completedBoxes.push(data.box);state.shareUrl=data.shareUrl; updateStatus();
     $("successName").textContent=data.displayName;$("successText").textContent="Vault "+data.box+" has opened. The hidden mechanism recognised your mind.";$("earnedPoints").textContent="+"+data.points+" POINTS";
     $("vault").classList.add("hm-open");
     setTimeout(()=>show("successOverlay"),650);
     if(data.registrationRequired){$("nextBtn").textContent="REGISTER TO CONTINUE";}
     else if(data.completed){$("nextBtn").textContent="FINISH";}
     else {$("nextBtn").textContent="NEXT VAULT";}
   } catch(e) {
     submitButton.disabled=false; submitButton.textContent="TEST THE LOCK";
     if(e.data?.blockedUntil){$("cooldownText").textContent=e.message;startCooldown(e.data.blockedUntil);show("cooldownOverlay");}
     else if(e.data?.registrationRequired)show("registerOverlay");
     else $("gameMessage").textContent=e.message;
   }
 });
 $("nextBtn").addEventListener("click",async()=>{
   if(state.status.currentBox>30){show("intro");$("intro").querySelector("h2").textContent="All 30 vaults opened";return;}
   if(state.status.guest && state.status.currentBox>=3){show("registerOverlay");return;}
   try{const data=await api("/session");state.status=data.status;if(!data.challenge){show("intro");$("intro").querySelector("h2").textContent="All 30 vaults opened";$("startBtn").hidden=true;return;}renderChallenge(data.challenge);show("game");}
   catch(e){$("gameMessage").textContent=e.message;}
 });
 $("shareBtn").addEventListener("click",async()=>{
   const url=location.origin+state.shareUrl;
   if(navigator.share){try{await navigator.share({title:"2Chat Hidden Mind",text:"I unlocked a Hidden Mind vault!",url});}catch(_){}}
   else if(navigator.clipboard){await navigator.clipboard.writeText(url);$("shareBtn").textContent="LINK COPIED";}
 });
 $("cooldownClose").addEventListener("click",async()=>{
   try{
     const data=await api("/session");
     state.status=data.status;
     if(data.challenge)renderChallenge(data.challenge);
     show("game");
   }catch(e){
     $("cooldownText").textContent=e.message;
   }
 });
 // If an account has just signed in after guest play, link the preserved guest run.
 async function claimGuestProgress(){
   const accountToken=localStorage.getItem("token");
   if(!accountToken||!state.guestId)return;
   try{
     const response=await fetch("/api/hidden-mind/claim-guest",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+accountToken},body:JSON.stringify({guestId:state.guestId})});
     if(response.ok){localStorage.removeItem("hmGuestToken");localStorage.removeItem("hmGuestId");state.guestToken="";state.guestId="";state.token=accountToken;}
   }catch(_){}
 }
 // Link guest progress before loading the account session. Running these
 // concurrently can race: /session may execute before /claim-guest finishes.
 (async()=>{
   await claimGuestProgress();
   if(localStorage.getItem("hmGuestToken")||localStorage.getItem("token")) await start();
 })();
})();
