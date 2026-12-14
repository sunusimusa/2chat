"use strict";
(() => {
 const $=id=>document.getElementById(id);
 const state={token:localStorage.getItem("hmGuestToken")||localStorage.getItem("token")||"",guestToken:localStorage.getItem("hmGuestToken")||"",guestId:localStorage.getItem("hmGuestId")||""};
 const auth=()=>state.token?{Authorization:"Bearer "+state.token}:{};
 async function api(path,options={}){const response=await fetch("/api/hidden-mind"+path,{...options,headers:{"Content-Type":"application/json",...auth(),...(options.headers||{})}});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.message||"Unable to load vaults.");return data;}
 async function claimGuest(){const accountToken=localStorage.getItem("token");if(!accountToken||!state.guestId)return;try{const response=await fetch("/api/hidden-mind/claim-guest",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+accountToken},body:JSON.stringify({guestId:state.guestId})});if(response.ok){localStorage.removeItem("hmGuestToken");localStorage.removeItem("hmGuestId");state.guestToken="";state.guestId="";state.token=accountToken;}}catch(_){}}
 function render(s){
  $("selectScore").textContent=s.score;$("selectProgress").textContent=Math.min(s.currentBox,30)+" / 30";$("selectProgressBar").style.width=(Math.min(s.currentBox-1,30)/30*100)+"%";
  $("vaultGrid").innerHTML=Array.from({length:30},(_,i)=>{const n=i+1,done=s.completedBoxes.includes(n),active=n===s.currentBox;if(active)return '<button type="button" class="hm-vault-tile active" data-enter-vault="true"><b>'+String(n).padStart(2,"0")+'</b>VAULT<span class="hm-vault-state">CONTINUE</span></button>';return '<div class="hm-vault-tile '+(done?"done":"locked")+'"><b>'+(done?"✓":String(n).padStart(2,"0"))+'</b>VAULT<span class="hm-vault-state">'+(done?"COMPLETED":"LOCKED")+'</span></div>';}).join("");
  const active=document.querySelector("[data-enter-vault]");if(active)active.addEventListener("click",()=>location.href="/hidden-mind-play.html");
  $("selectMessage").textContent=s.currentBox>30?"All 30 vaults have been completed. Excellent work!":s.registrationRequired?"Create a 2Chat account to continue beyond Vault 2.":"Tap the highlighted vault to enter.";
  if(s.registrationRequired)$("selectMessage").innerHTML='You have completed the guest vaults. <a href="/register.html">Create a 2Chat account</a> to continue.';
 }
 async function init(){try{await claimGuest();let data;if(state.guestToken){state.token=state.guestToken;data=await api("/session");}else if(localStorage.getItem("token")){state.token=localStorage.getItem("token");data=await api("/start",{method:"POST"});}else{state.token="";data=await api("/start",{method:"POST"});}if(data.token){state.guestToken=data.token;state.token=data.token;localStorage.setItem("hmGuestToken",data.token);const payload=JSON.parse(atob(data.token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));state.guestId=payload.guestId;localStorage.setItem("hmGuestId",state.guestId);}render(data.status);}catch(e){$("selectMessage").textContent=e.message;}}
 init();
})();