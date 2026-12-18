(function(){
"use strict";
const token=localStorage.getItem("token");
if(!token){location.replace("/login.html");return;}
const $=id=>document.getElementById(id);
const catalogNode=$("catalog"), progressNode=$("myProgress"), detailNode=$("detail"), statusNode=$("status");
let currentSkill=null;
async function api(path,options={}){
 const response=await fetch("/api/earn-skills"+path,{...options,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json",...(options.headers||{})}});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||!data.success)throw new Error(data.message||"Request failed.");
 return data;
}
function node(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
function renderCatalog(skills){
 catalogNode.replaceChildren();$("catalogCount").textContent=skills.length+" learning paths";
 skills.forEach(skill=>{
  const card=node("article","skill-card"),meta=node("div","skill-meta");
  meta.append(node("span","chip",skill.category),node("span","chip",skill.level),node("span","chip",skill.duration));
  card.append(meta,node("h3","",skill.title),node("p","",skill.summary));
  const ul=node("ul");skill.outcomes.forEach(x=>ul.append(node("li","",x)));card.append(ul);
  const btn=node("button","primary",skill.progress?(skill.progress.status==="paused"?"Resume path":"Continue learning"):"Start learning");
  btn.type="button";btn.addEventListener("click",()=>openSkill(skill.id));card.append(btn);catalogNode.append(card);
 });
}
function renderProgress(items){
 progressNode.replaceChildren();
 if(!items.length){progressNode.append(node("p","muted","You have not started a learning path yet."));return;}
 items.forEach(item=>{
  const p=item.progress,card=node("article","progress-card"),grow=node("div","grow");
  grow.append(node("h3","",item.title),node("p","",p.completedLessons+"/"+p.totalLessons+" lessons · "+p.completedTasks+"/"+p.totalTasks+" practice tasks · "+p.status));
  const bar=node("div","bar"),fill=node("i");fill.style.width=p.percent+"%";bar.append(fill);grow.append(bar);
  const btn=node("button","secondary","Open");btn.type="button";btn.addEventListener("click",()=>openSkill(item.id));
  card.append(grow,btn);progressNode.append(card);
 });
}
function renderDetail(skill){
 currentSkill=skill;detailNode.hidden=false;detailNode.replaceChildren();
 const p=skill.progress;
 detailNode.append(node("p","eyebrow dark","LEARNING PATH"),node("h2","",skill.title),node("p","detail-intro",skill.summary+" This path is learning guidance, not a professional certificate or income guarantee."));
 const summary=node("p","muted",p?("Progress: "+p.percent+"% · "+p.completedLessons+"/"+p.totalLessons+" lessons · "+p.completedTasks+"/"+p.totalTasks+" tasks"):"Start this path to save your progress.");
 detailNode.append(summary);
 if(!p){const start=node("button","primary","Start this learning path");start.type="button";start.addEventListener("click",()=>startSkill(skill.id));detailNode.append(start);}
 else{
  const isCompleted=p.status==="completed";
  if(isCompleted){const notice=node("div","completed-notice","Congratulations! You have completed this learning path. Your progress is saved.");notice.setAttribute("role","status");detailNode.append(notice);}
  skill.modules.forEach(module=>{
   const section=node("section","module");section.append(node("h3","",module.title));
   module.lessons.forEach(lesson=>{
    const label=node("label","item"),check=document.createElement("input");check.type="checkbox";check.checked=p.completedLessonIds.includes(lesson.id);check.disabled=isCompleted;
    check.addEventListener("change",()=>toggleItem("completedLessonIds",lesson.id,check.checked));
    const copy=node("span","",lesson.title);copy.append(node("small","",lesson.objective));
    if(lesson.resourceUrl){const a=node("a","","Open free resource");a.href=lesson.resourceUrl;a.target="_blank";a.rel="noopener noreferrer";copy.append(a);}
    label.append(check,copy);section.append(label);
   });
   module.tasks.forEach(task=>{
    const label=node("label","item"),check=document.createElement("input");check.type="checkbox";check.checked=p.completedTaskIds.includes(task.id);check.disabled=isCompleted;
    check.addEventListener("change",()=>toggleItem("completedTaskIds",task.id,check.checked));
    const copy=node("span","",task.title);copy.append(node("small","",task.brief));label.append(check,copy);section.append(label);
   });
   detailNode.append(section);
  });
  const actions=node("div","detail-actions");
  if(!isCompleted){
   const pause=node("button","secondary",p.status==="paused"?"Resume path":"Pause path");pause.type="button";pause.addEventListener("click",()=>setStatus(p.status==="paused"?"active":"paused"));actions.append(pause);
   const finish=node("button","primary", "Finish path");finish.type="button";finish.disabled=p.percent!==100;finish.addEventListener("click",()=>setStatus("completed"));actions.append(finish);
  }else{
   const completed=node("button","completed-button","Completed ✓");completed.type="button";completed.disabled=true;actions.append(completed);
  }
  detailNode.append(actions);
 }
 detailNode.scrollIntoView({behavior:"smooth",block:"start"});
}
async function openSkill(id){statusNode.textContent="Loading learning path…";try{const data=await api("/"+encodeURIComponent(id));renderDetail(data.skill);statusNode.textContent="";}catch(e){statusNode.textContent=e.message;}}
async function startSkill(id){try{const data=await api("/"+encodeURIComponent(id)+"/start",{method:"POST",body:"{}"});renderDetail(data.skill);await loadAll();statusNode.textContent="Your learning path is saved."; }catch(e){statusNode.textContent=e.message;}}
async function saveProgress(body){if(!currentSkill?.progress)return;try{const data=await api("/progress/"+encodeURIComponent(currentSkill.progress.id),{method:"PATCH",body:JSON.stringify(body)});renderDetail(data.skill);await loadAll();statusNode.textContent="Progress saved."; }catch(e){statusNode.textContent=e.message;}}
function toggleItem(field,id,checked){const values=new Set(currentSkill.progress[field]);if(checked)values.add(id);else values.delete(id);saveProgress({[field]:[...values]});}
function setStatus(status){saveProgress({status});}
async function loadAll(){const [catalog,progress]=await Promise.all([api("/catalog"),api("/me")]);renderCatalog(catalog.skills);renderProgress(progress.progress);}
(async()=>{try{await loadAll();}catch(e){statusNode.textContent=e.message;catalogNode.replaceChildren(node("p","muted","Unable to load learning paths. Please refresh and try again."));}})();
})();