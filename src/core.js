(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Keyspan = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";
  const DAY = 86400000;
  const PHASES = {pickup:"Old home",dropoff:"New home",both:"Both homes",any:"Anywhere"};
  const ANCHORS = {newKey:"New keys",move:"Move day",oldKey:"Old keys due",fixed:"Fixed date"};
  const LIMIT = 90;
  const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
  function day(date) {
    if (typeof date !== "string" || !DATE_PATTERN.test(date) || date < "1899-01-01" || date > "2200-12-31") throw Error("Enter a valid date.");
    const t = Date.parse(date + "T00:00:00Z");
    if (!Number.isFinite(t) || new Date(t).toISOString().slice(0,10) !== date) throw Error("Enter a valid date.");
    return t / DAY;
  }
  function date(n) { return new Date(n * DAY).toISOString().slice(0,10); }
  function boundedDate(value) {
    day(value);
    if (value < "1900-01-01" || value > "2199-12-31") throw Error("Dates must be between 1900 and 2199.");
    return value;
  }
  const add = (value,n) => date(day(value)+n);
  function clean(value,max,required=false) {
    if (typeof value !== "string" || /[\u0000-\u001F\u007F]/.test(value) || value.length > max) throw Error("Invalid plan text.");
    value=value.trim();
    if(required && !value) throw Error("A title is required.");
    return value;
  }
  function normalizeTask(t) {
    if(!t || typeof t !== "object" || !/^[a-z0-9_-]{1,40}$/i.test(t.id || "") || typeof t.id !== "string" || typeof t.place!=="string" || !Object.hasOwn(PHASES,t.place) || typeof t.anchor!=="string" || !Object.hasOwn(ANCHORS,t.anchor) || typeof t.done!=="boolean") throw Error("An invalid task was found.");
    if(t.anchor !== "fixed" && (!Number.isInteger(t.offset) || Math.abs(t.offset)>365)) throw Error("Choose an offset from −365 to 365 days.");
    return {id:t.id,title:clean(t.title,84,true),note:clean(t.note??"",160),place:t.place,anchor:t.anchor,offset:t.anchor==="fixed"?0:t.offset,fixed:t.anchor==="fixed"?boundedDate(t.fixed):null,done:t.done};
  }
  function normalizePlan(p) {
    if(!p || (p.schema!==1 && p.schema!==2) || !/^[a-z0-9_-]{1,40}$/i.test(p.id||"") || typeof p.id!=="string" || !p.dates || !Array.isArray(p.tasks) || p.tasks.length>LIMIT) throw Error("This is not a Keyspan Atlas plan (or has too many tasks).");
    const dates = Object.fromEntries(["newKey","move","oldKey"].map(k=>[k,boundedDate(p.dates[k])]));
    const tasks=p.tasks.map(normalizeTask);
    if (new Set(tasks.map(t=>t.id)).size!==tasks.length) throw Error("Task IDs must be unique.");
    return {schema:planSchema(tasks),id:p.id,name:clean(p.name,60,true),dates,tasks};
  }
  // Version 1 readers cannot represent a trip needing both keys. Single-site
  // plans stay in the original format; an old reader rejects a new transfer.
  function planSchema(tasks){return tasks.some(t=>t.place==="both")?2:1;}
  function serializePlan(p){return JSON.stringify({...p,schema:planSchema(p.tasks)},null,2)+"\n";}
  function accessIssue(place,n,oldDay,newDay){
    const missing=[];
    if((place==="pickup" || place==="both") && n>oldDay)missing.push("Old-home access has ended");
    if((place==="dropoff" || place==="both") && n<newDay)missing.push("New-home access hasn’t started");
    return missing.length?missing.join("; "):null;
  }
  function due(p,t){return t.anchor==="fixed"?t.fixed:add(p.dates[t.anchor],t.offset);}
  function assess(p){
    const newDay=day(p.dates.newKey),oldDay=day(p.dates.oldKey),moveDay=day(p.dates.move);
    const separate = newDay-oldDay;
    const corridor=separate<=0 ? {kind:"overlap",days:1-separate,start:newDay,end:oldDay} :
      separate===1 ? {kind:"adjacent",days:0,start:oldDay,end:newDay} : {kind:"gap",days:separate-1,start:oldDay+1,end:newDay-1};
    const moveAccess={old:moveDay<=oldDay,new:moveDay>=newDay};
    const tasks=p.tasks.map(t=>{const d=due(p,t), n=day(d);return {...t,due:d,issue:accessIssue(t.place,n,oldDay,newDay)};})
      .sort((a,b)=>day(a.due)-day(b.due)||p.tasks.findIndex(t=>t.id===a.id)-p.tasks.findIndex(t=>t.id===b.id));
    return {corridor,moveAccess,tasks,conflicts:tasks.filter(t=>t.issue&&!t.done),completed:tasks.filter(t=>t.done).length};
  }
  function formatDate(s, full=false) {
    return new Date(day(s)*DAY).toLocaleDateString("en-GB",{month:"short",day:"numeric",...(full?{year:"numeric"}:{}),timeZone:"UTC"});
  }
  function relative(t) {
    if(t.anchor==="fixed")return "Fixed date";
    if(t.offset===0)return "On "+ANCHORS[t.anchor].toLowerCase();
    return Math.abs(t.offset)+"d "+(t.offset<0?"before":"after")+" "+ANCHORS[t.anchor].toLowerCase();
  }
  function csvCell(input) {
    let s=String(input);
    if (/^\s*[=+@-]/.test(s)) s="'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  }
  function csv(p){
    return [["Date","Task","Location","Timing rule","Status","Access note","Notes"],...assess(p).tasks.map(t=>[t.due,t.title,PHASES[t.place],relative(t),t.done?"Done":"Open",t.issue||"",t.note])].map(row=>row.map(csvCell).join(",")).join("\r\n")+"\r\n";
  }
  function icalEscape(s){return String(s).replace(/\\/g,"\\\\").replace(/\r?\n/g,"\\n").replace(/;/g,"\\;").replace(/,/g,"\\,");}
  function fold(s){
    const enc=new TextEncoder(); let lines=[],line="",bytes=0;
    for(const c of s){const size=enc.encode(c).length;if(bytes+size>75){lines.push(line);line=" ";bytes=1;}line+=c;bytes+=size;}
    lines.push(line);return lines.join("\r\n");
  }
  function calendar(p, stamp) {
    const ts=(stamp??new Date()).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");
    const events=[
      ...Object.keys(p.dates).map(k=>({id:"anchor-"+k,title:ANCHORS[k],due:p.dates[k],note:"Moving milestone"})),
      ...assess(p).tasks.filter(t=>!t.done&&!t.issue).map(t=>({id:"task-"+t.id,title:t.title,due:t.due,note:[PHASES[t.place],t.note].filter(Boolean).join(" · ")}))
    ];
    const compact=s=>s.replace(/-/g,"");
    return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Keyspan Atlas//Moving Plan//EN","CALSCALE:GREGORIAN","X-WR-CALNAME:"+icalEscape(p.name),
      ...events.flatMap(t=>["BEGIN:VEVENT","UID:"+p.id+"-"+t.id+"@keyspan-atlas.invalid","DTSTAMP:"+ts,"DTSTART;VALUE=DATE:"+compact(t.due),"DTEND;VALUE=DATE:"+compact(add(t.due,1)),"SUMMARY:"+icalEscape(t.title),"DESCRIPTION:"+icalEscape(t.note),"END:VEVENT"]),
      "END:VCALENDAR"].map(fold).join("\r\n")+"\r\n";
  }
  function example(){
    return normalizePlan({schema:1,id:"atlas-demo",name:"The Oak Street move",dates:{newKey:"2027-06-19",move:"2027-06-19",oldKey:"2027-06-16"},
      tasks:[
        {id:"util",title:"Book utility transfer",place:"any",anchor:"move",offset:-14,note:"Confirm both account dates.",done:true},
        {id:"mail",title:"Confirm mail forwarding",place:"any",anchor:"oldKey",offset:-5,note:"Schedule it before handing over keys.",done:false},
        {id:"meter",title:"Photograph the final meter readings",place:"pickup",anchor:"oldKey",offset:0,note:"Save photos with checkout notes.",done:false},
        {id:"collect",title:"Collect the last boxes",place:"pickup",anchor:"move",offset:-1,note:"Move this earlier or arrange storage.",done:false},
        {id:"lift",title:"Confirm the lift booking",place:"any",anchor:"fixed",fixed:"2027-06-17",note:"Fixed appointment; does not follow the move.",done:false},
        {id:"meet",title:"Take entry-condition photos",place:"dropoff",anchor:"newKey",offset:0,note:"Before carrying in furniture.",done:false},
        {id:"spare",title:"Label spare keys",place:"dropoff",anchor:"newKey",offset:2,note:"Keep a separate set ready.",done:false},
        {id:"check",title:"Confirm the first post-move delivery",place:"any",anchor:"move",offset:6,note:"Check the delivery address.",done:false}
      ]});
  }
  function uid(){return (typeof crypto!=="undefined" && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,12));}
  function blank(now=new Date()) {
    const today=String(now.getFullYear()).padStart(4,"0")+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");
    return normalizePlan({schema:1,id:uid(),name:"Untitled move",dates:{newKey:today,move:today,oldKey:today},tasks:[]});
  }
  return {PHASES,ANCHORS,LIMIT,day,date,add,normalizeTask,normalizePlan,serializePlan,due,assess,formatDate,relative,csvCell,csv,icalEscape,fold,calendar,example,blank,uid};
});
