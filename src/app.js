(() => {
  "use strict";
  const K = globalThis.Keyspan;
  const $ = id => document.getElementById(id);
  const anchors = ["newKey","move","oldKey"];
  const esc = value => String(value).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const plural = (n,word) => n+" "+word+(n===1?"":"s");
  const f = date => K.formatDate(date,date.slice(0,4)!==plan.dates.move.slice(0,4));
  let plan=K.example(), dirty=false, filter="all", editing=null, previousFocus=null, nextPlan=null, timer;
  function notice(msg){
    clearTimeout(timer);$("notice").textContent=msg;
    timer=setTimeout(()=>$("notice").textContent="",4800);
  }
  function inputDates(){anchors.forEach(k=>$(k).value=plan.dates[k]);$("planName").value=plan.name;}
  function resetFilters(){filter="all";document.querySelectorAll("[data-filter]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.filter===filter)));}
  function replace(p){
    plan=p;dirty=false;resetFilters();inputDates();render();
  }
  function askReplace(p){
    if(!dirty){replace(p);return;}
    nextPlan=p;
    $("replaceDialog").returnValue="";
    $("replaceDialog").showModal();
  }
  $("keepPlan").addEventListener("click",()=>{nextPlan=null;$("replaceDialog").close();});
  $("replacePlan").addEventListener("click",()=>{
    if(nextPlan)replace(nextPlan);
    nextPlan=null;
    $("replaceDialog").close();
  });
  $("replaceDialog").addEventListener("cancel",()=>{nextPlan=null;});
  function renderMap(a){
    const vals=anchors.map(k=>K.day(plan.dates[k]));
    const [start,end]=[Math.min(...vals)-2,Math.max(...vals)+2];
    const w=end-start+1;
    const x=n=>((n-start)/w*100);
    const center=n=>x(n+.5);
    const pr=n=>Number(n.toFixed(5))+"%";
    const band=(left,right,className,top)=>'<div class="'+className+'" style="left:'+pr(x(left))+';width:'+pr(x(right)-x(left))+(top===undefined?'':';top:'+top+'px')+'"></div>';
    const {corridor:g}=a;
    const title=g.kind==="gap"?plural(g.days,"day")+" without home access":g.kind==="overlap"?plural(g.days,"day")+" with both homes accessible":"Key dates are adjacent; no overlap";
    const d0=K.day(plan.dates.oldKey), d1=K.day(plan.dates.newKey), d2=K.day(plan.dates.move);
    const plotted=a.tasks.filter(t=>K.day(t.due)>=start&&K.day(t.due)<=end);
    const marks = new Map();
    for(const t of plotted){
      const n=K.day(t.due);
      const prior=marks.get(n)||[];
      prior.push(t);marks.set(n,prior);
    }
    const dots=Array.from(marks,([n,same])=>same.slice(0,3).map((t,i)=>'<i class="task-dot'+(t.issue&&!t.done?' warn':'')+'" style="left:'+pr(center(n))+';top:'+(112+i*7)+'px" title="'+esc(t.title)+'"></i>').join("")).join("");
    const tickDates=[start,...(w>=16?[start+Math.floor(w/2)]:[]),end];
    const ticks=tickDates.map((n,i)=>'<span class="tick'+(i===tickDates.length-1?' end':'')+'" style="left:'+pr(i===tickDates.length-1?100:x(n))+'">'+esc(f(K.date(n)))+'</span>').join("");
    $("map").innerHTML=
      '<div class="map-grid" aria-hidden="true"><div class="labels"><span></span><span>Old home</span><span>New home</span><span>Tasks</span></div><div class="chart">'+
      (g.days?band(g.start,g.end+1,"chart-band "+g.kind):"")+band(start,d0+1,"rail old")+band(d1,end+1,"rail new")+
      '<div class="today-line" style="left:'+pr(center(d2))+'"></div><span class="map-tip" style="left:'+pr(center(d2))+'">MOVE · '+esc(f(plan.dates.move))+'</span>'+dots+ticks+'</div></div>'+
      '<p class="sr">Timeline: '+esc(title)+'. Old keys due '+esc(f(plan.dates.oldKey))+'. New keys '+esc(f(plan.dates.newKey))+'. Move day '+esc(f(plan.dates.move))+'.</p>'+
      '<div class="dots-legend"><span><i class="key '+(g.kind==="gap"?"range-gap":"")+'"></i>'+esc(g.kind==="gap"?"Neither home":g.kind==="overlap"?"Both homes":"No overlap")+'</span><span><i class="key mark"></i>Task dates near the move</span><span><i class="key warn"></i>Access conflict</span></div>';
  }
  function renderSummary(a){
    const {corridor:g}=a;
    const summary=g.kind==="gap"?
      ["days","Neither home is accessible","Neither key is available "+f(K.date(g.start))+" to "+f(K.date(g.end))+". Plan where belongings go in between."]:
      g.kind==="overlap"?["days","Both homes are accessible","Both keys are available "+f(K.date(g.start))+" to "+f(K.date(g.end))+". You can stage belongings across that window."]:
      ["days","No overlap, no full gap","The old keys are due one day before the new keys are available. Check your overnight arrangements."];
    const mv=a.moveAccess.old&&a.moveAccess.new?"Both homes":a.moveAccess.old?"Old home only":a.moveAccess.new?"New home only":"Neither home";
    $("summary").innerHTML='<p class="eyebrow"><span>↔</span> KEY HANDOVER</p><div class="metric">'+g.days+' <em>'+esc(g.days===1?"day":summary[0])+'</em></div>'+
      '<h3>'+esc(summary[1])+'</h3><p>'+esc(summary[2])+'</p><div class="divider"></div>'+
      '<div class="miniline"><span>Access on move day</span><b>'+esc(mv)+'</b></div><div class="miniline"><span>Tasks to reschedule</span><b>'+a.conflicts.length+'</b></div><div class="miniline"><span>Done</span><b>'+a.completed+' / '+a.tasks.length+'</b></div>';
  }
  function renderTasks(a){
    let shown=0;
    $("taskList").innerHTML=a.tasks.map((t)=>{
      const hidden=(filter==="open"&&t.done)||(filter==="done"&&!t.done)||(filter==="access"&&(!t.issue||t.done));
      if(!hidden) shown++;
      return '<article class="task-row"'+(hidden?' hidden':'')+'>'+
        '<input class="check" type="checkbox" '+(t.done?"checked ":"")+'data-done="'+esc(t.id)+'" aria-label="Mark '+esc(t.title)+' done">'+
        '<time datetime="'+esc(t.due)+'">'+esc(f(t.due))+'</time>'+
        '<div class="task-copy"><h3>'+esc(t.title)+'</h3>'+(t.note?'<p>'+esc(t.note)+'</p>':'')+(t.issue?'<p class="access-note">'+(t.done?"Past access conflict: ":"")+esc(t.issue)+'</p>':'')+'</div>'+
        '<div class="task-meta"><p class="place">'+esc(K.PHASES[t.place])+'</p><p>'+esc(K.relative(t))+'</p></div>'+
        '<button class="text-btn" type="button" data-edit="'+esc(t.id)+'" aria-label="Edit '+esc(t.title)+'">Edit</button></article>';
    }).join("")+(shown?"":'<p class="task-empty">'+(plan.tasks.length?"No tasks in this view.":"No tasks yet. Add one and attach it to a date.")+'</p>');
    $("taskCount").textContent=shown+" / "+a.tasks.length+" SHOWN";
    $("addTask").disabled=plan.tasks.length>=K.LIMIT;
  }
  function render(){
    const a=K.assess(plan);
    renderMap(a);renderSummary(a);renderTasks(a);
  }
  anchors.forEach(k=>$(k).addEventListener("change",()=>{
    const v=$(k).value;
    try{const next=K.normalizePlan({...plan,dates:{...plan.dates,[k]:v}});if(v!==plan.dates[k]){plan=next;dirty=true;render();}}
    catch(error){$(k).value=plan.dates[k];notice(error.message);}
  }));
  $("planName").addEventListener("input",event=>{
    const v=event.target.value.trim();
    if(v&&v!==plan.name){plan.name=v;dirty=true;}
  });
  $("planName").addEventListener("change",()=>{$("planName").value=plan.name;});
  document.querySelector(".filters").addEventListener("click",event=>{
    const b=event.target.closest("[data-filter]");if(!b)return;
    filter=b.dataset.filter;
    document.querySelectorAll("[data-filter]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));
    renderTasks(K.assess(plan));
  });
  function openTask(t=null){
    previousFocus=document.activeElement;editing=t?.id??null;
    $("dialogTitle").textContent=t?"Edit a task":"Add a task";
    $("taskTitle").value=t?.title??"";
    $("taskPlace").value=t?.place??"any";
    $("taskAnchor").value=t?.anchor??"move";
    $("taskOffset").value=t?.offset??0;
    $("taskFixed").value=t?.fixed??plan.dates.move;
    $("taskNote").value=t?.note??"";
    $("deleteTask").hidden=!t;
    syncFields();syncBothHint();$("taskDialog").showModal();$("taskTitle").focus();
  }
  function syncBothHint(){
    const place=$("taskPlace"), hint=$("bothHint");
    hint.hidden=place.value!=="both";
    if(hint.hidden){place.removeAttribute("aria-describedby");hint.textContent="";return;}
    const {newKey,oldKey}=plan.dates;
    const start=K.formatDate(newKey,true),end=K.formatDate(oldKey,true);
    hint.textContent=newKey>oldKey
      ?"No shared day with these key dates. Arrange separate pickup and delivery, or change a handover."
      :(newKey===oldKey?"Shared day: "+start+".":"Shared days: "+start+" to "+end+".")+" Confirm the handover times.";
    place.setAttribute("aria-describedby","bothHint");
  }
  $("taskPlace").addEventListener("change",syncBothHint);
  function syncFields(){
    const fixed=$("taskAnchor").value==="fixed";
    $("fixedWrap").hidden=!fixed;$("taskFixed").required=fixed;$("taskFixed").disabled=!fixed;
    $("offsetWrap").hidden=fixed;$("taskOffset").required=!fixed;$("taskOffset").disabled=fixed;
  }
  $("taskAnchor").addEventListener("change",syncFields);
  $("addTask").addEventListener("click",()=>{if(plan.tasks.length<K.LIMIT)openTask();});
  $("taskList").addEventListener("click",event=>{
    const el=event.target.closest("[data-edit]");if(el)openTask(plan.tasks.find(t=>t.id===el.dataset.edit));
  });
  $("taskList").addEventListener("change",event=>{
    if(!event.target.matches("[data-done]"))return;
    const id=event.target.dataset.done;
    const t=plan.tasks.find(t=>t.id===id);if(!t)return;
    t.done=event.target.checked;dirty=true;
    render();
    const again=Array.from(document.querySelectorAll("[data-done]")).find(el=>el.dataset.done===id&&!el.closest("[hidden]"));
    (again??document.querySelector('[data-filter][aria-pressed="true"]')).focus();
    notice(t.done?"Task marked done.":"Task reopened.");
  });
  $("taskDialog").addEventListener("close",()=>{
    if(previousFocus?.isConnected)previousFocus.focus();
    else $("addTask").focus();
  });
  $("dismissTask").addEventListener("click",()=>$("taskDialog").close());
  $("cancelTask").addEventListener("click",()=>$("taskDialog").close());
  $("deleteTask").addEventListener("click",()=>{
    if(!editing)return;
    const deleted=plan.tasks.find(t=>t.id===editing);
    const pop=plan.tasks.indexOf(deleted);
    if(pop<0)return;
    plan.tasks.splice(pop,1); dirty=true;
    $("taskDialog").close();render();
    notice("Task removed.");
  });
  $("taskForm").addEventListener("submit",event=>{
    event.preventDefault();
    const current=plan.tasks.find(t=>t.id===editing);
    if(!current&&plan.tasks.length>=K.LIMIT)return;
    const keepId=current?.id??K.uid();
    try{
      const task=K.normalizeTask({
        id:keepId,title:$("taskTitle").value,place:$("taskPlace").value,anchor:$("taskAnchor").value,
        offset:Number($("taskOffset").value),fixed:$("taskFixed").value,note:$("taskNote").value,done:current?.done??false
      });
      if(current)plan.tasks.splice(plan.tasks.indexOf(current),1,task);
      else plan.tasks.push(task);
      dirty=true;$("taskDialog").close();render();notice(current?"Task updated.":"Task added.");
    }catch(error){notice(error.message);}
  });
  function download(filename,data,type) {
    const url=URL.createObjectURL(new Blob([data],{type}));
    const a=document.createElement("a");a.href=url;a.download=filename;
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  $("savePlan").addEventListener("click",()=>{
    download("keyspan-atlas-plan.json",K.serializePlan(plan),"application/json");
    dirty=false;notice("Plan saved as JSON.");
  });
  $("loadDemo").addEventListener("click",()=>askReplace(K.example()));
  $("startBlank").addEventListener("click",()=>askReplace(K.blank()));
  $("openPlan").addEventListener("click",()=>$("planFile").click());
  $("planFile").addEventListener("change",async event=>{
    const file=event.target.files?.[0];
    event.target.value="";
    if(!file)return;
    try {
      if(file.size>300000)throw Error("The plan is too large (maximum 300 KB).");
      askReplace(K.normalizePlan(JSON.parse(await file.text())));
    } catch(error) {notice("Plan not opened. "+(error instanceof SyntaxError?"This is not valid JSON.":error.message));}
  });
  $("exportCsv").addEventListener("click",()=>{download("keyspan-atlas-checklist.csv",K.csv(plan),"text/csv;charset=utf-8");notice("All checklist rows downloaded.");});
  $("exportCalendar").addEventListener("click",()=>{
    const n=K.assess(plan).conflicts.length;
    download("keyspan-atlas-calendar.ics",K.calendar(plan),"text/calendar;charset=utf-8");
    notice(n?"Calendar downloaded. "+plural(n,"task")+" with access conflicts omitted.":"Calendar downloaded.");
  });
  $("printPlan").addEventListener("click",()=>window.print());
  inputDates();render();
})();
