"use strict";
const test=require("node:test"), A=require("node:assert/strict"), K=require("../src/core.js");
const p=()=>K.example();
const t=(x,id)=>K.assess(x).tasks.find(i=>i.id===id);
const stamp = new Date("2026-12-19T16:10:00Z");
test("strict date parsing rejects rollover, invalid and non-ISO dates",()=>{
  for(const d of ["2027-02-29","2027-02-31","2027-13-20","2027-06-00","2027-6-01",null,"12/03/2027"])A.throws(()=>K.day(d),/valid date/);
  A.equal(K.date(K.day("2000-02-29")),"2000-02-29");
});
test("calendar arithmetic crosses leap days, years and clock-change weekends",()=>{
  A.equal(K.add("2028-02-28",2),"2028-03-01");A.equal(K.add("2026-12-31",1),"2027-01-01");
  A.equal(K.add("2027-03-13",3),"2027-03-16");A.equal(K.add("2027-11-07",-2),"2027-11-05");
  A.equal(K.add("1900-01-01",-365),"1899-01-01");A.equal(K.add("2199-12-31",365),"2200-12-31");
});
test("demo derives two full days without access and a box collection conflict",()=>{
  const a=K.assess(p());A.deepEqual(a.corridor,{kind:"gap",days:2,start:K.day("2027-06-17"),end:K.day("2027-06-18")});
  A.deepEqual(a.moveAccess,{old:false,new:true});A.deepEqual(a.conflicts.map(t=>t.id),["collect"]);A.equal(a.completed,1);
});
test("same key day is one shared calendar day; adjacent dates are not a full gap",()=>{
  const x=p();x.dates.oldKey=x.dates.newKey;A.equal(K.assess(x).corridor.kind,"overlap");A.equal(K.assess(x).corridor.days,1);
  x.dates.oldKey="2027-06-18";A.equal(K.assess(x).corridor.kind,"adjacent");A.equal(K.assess(x).corridor.days,0);
});
test("key handoff arithmetic matches independent per-day enumeration over 1681 cases",()=>{
  const base="2027-06-16";
  for(let i=-20;i<=20;i++)for(let j=-20;j<=20;j++){
    const x={...p(),dates:{...p().dates,oldKey:K.add(base,i),newKey:K.add(base,j)}};
    let shared=0,gap=0;
    for(let d=-22;d<=22;d++){if(d<=i&&d>=j)shared++;if(d>i&&d<j)gap++;}
    const a=K.assess(x).corridor;A.equal(a.kind,shared?"overlap":gap?"gap":"adjacent");A.equal(a.days,shared||gap);
  }
});
test("moves shift relative tasks while fixed appointments remain fixed",()=>{
  const x=p();x.dates.move="2027-06-17";
  A.equal(t(x,"collect").due,"2027-06-16");A.equal(t(x,"collect").issue,null);A.equal(t(x,"lift").due,"2027-06-17");
  A.deepEqual(K.assess(x).moveAccess,{old:false,new:false});
});
test("new-home conflict directionality and inclusive key dates",()=>{
  const x=p();x.tasks.find(t=>t.id==="meet").offset=-1;
  A.match(t(x,"meet").issue,/hasn’t started/);x.tasks.find(t=>t.id==="meet").offset=0;A.equal(t(x,"meet").issue,null);
  A.equal(t(x,"meter").due,x.dates.oldKey);A.equal(t(x,"meter").issue,null);
});
test("completed conflict remains visible in record but is not open",()=>{
  const x=p();x.tasks.find(t=>t.id==="collect").done=true;
  A.equal(K.assess(x).conflicts.length,0);A.equal(K.assess(x).completed,2);A.ok(t(x,"collect").issue);
});
test("dates sort, equal dates keep authored task order",()=>{
  const x=p();x.tasks[1]={...x.tasks[1],anchor:"move",offset:-14};
  const l=K.assess(x).tasks;A.deepEqual(l.slice(0,2).map(t=>t.id),["util","mail"]);
  for(let i=1;i<l.length;i++)A.ok(l[i-1].due<=l[i].due);
});
test("CSV exports done, blocked, fixed and open tasks and protects formula-like text",()=>{
  const x=p();x.tasks[0].title='=SUM(1,2)'; x.tasks[0].note='quoted "feel"';
  const s=K.csv(x);A.match(s,/"'=SUM\(1,2\)"/);A.match(s,/"quoted ""feel"""/);A.match(s,/"Done"/);
  A.match(s,/Old-home access has ended/);A.match(s,/Fixed date/);A.equal(s.split("\r\n").length,x.tasks.length+2);
  for(const s of ["=1","+a","-a","  @x"])A.ok(K.csvCell(s).startsWith('"\''));
  A.equal(K.csvCell("ordinary"),'"ordinary"');
});
test("ICS exports three anchors and six open conflict-free demo tasks only",()=>{
  const s=K.calendar(p(),stamp);A.equal(s.match(/BEGIN:VEVENT/g).length,9);A.match(s,/DTSTAMP:20261219T161000Z/);
  A.match(s,/DTSTART;VALUE=DATE:20270619\r\nDTEND;VALUE=DATE:20270620/);
  A.doesNotMatch(s,/Collect the last boxes|Book utility transfer/);A.match(s,/Photograph the final meter readings/);
});
test("ICS escapes separators and folds UTF-8 without splitting a character",()=>{
  const x=p();x.tasks[1].title='é🌿'.repeat(40);x.tasks[1].note="A; B,C \\ D";
  const s=K.calendar(x,stamp);A.match(s,/A\\; B\\,C \\\\ D/);
  for(const l of s.split("\r\n")) A.ok(Buffer.byteLength(l)<=75,l);
  A.match(s.replace(/\r\n /g,""),new RegExp('SUMMARY:'+'é🌿'.repeat(40),'u'));
});
test("ICS UIDs distinguish anchor and task names, stable across reschedule",()=>{
  const x=p(), u=s=>s.match(/^UID:.*$/gm).sort(),before=K.calendar(x,stamp);
  x.dates.oldKey="2027-06-15"; const after=K.calendar(x,stamp);
  A.deepEqual(u(before),u(after));A.equal(new Set(u(after)).size,9);
});
test("import normalizes unknown fields and rejects duplicates, bad anchors, excessive offsets and schema",()=>{
  const x=p();A.deepEqual(K.normalizePlan(JSON.parse(JSON.stringify(x))),x);
  A.equal(K.normalizePlan({...x,password:"dummy"}).password,undefined);
  for(const value of [
    {...x,schema:3},{...x,tasks:[x.tasks[0],x.tasks[0]]},{...x,tasks:[{...x.tasks[0],anchor:"constructor"}]},
    {...x,tasks:[{...x.tasks[0],offset:366}]},{...x,tasks:[{...x.tasks[0],title:" "}]} ,
    {...x,tasks:[{...x.tasks[0],done:"false"}]},{...x,dHCP:true,dates:{...x.dates,move:"2200-01-01"}},
    {...x,tasks:Array.from({length:91},(_,i)=>({...x.tasks[0],id:"item-"+i}))}
  ])A.throws(()=>K.normalizePlan(value));
});
test("blank plan follows today's local civil date and starts with no tasks",()=>{
  const x=K.blank(new Date(2028,1,29,12));
  A.deepEqual(x.dates,{newKey:"2028-02-29",move:"2028-02-29",oldKey:"2028-02-29"});
  A.equal(x.tasks.length,0);A.notEqual(x.id,K.blank(new Date(2028,1,29,12)).id);
});

function sameDayHaul(dates, when, opts={}) {
  const plan = K.normalizePlan({...p(), dates, tasks:[]});
  plan.tasks=[K.normalizeTask({id:"haul", title:"Move sofa door to door", place:"both", anchor:"fixed", fixed:when, note:"", done:false, ...opts})];
  return plan;
}
test("door-to-door tasks require both keys, even when their dates are adjacent or in a gap",()=>{
  const origin="2027-06-16";
  let cases=0;
  for(let old=-3;old<=3;old++)for(let next=-3;next<=3;next++)for(let due=-4;due<=4;due++){
    const dates={oldKey:K.add(origin,old),newKey:K.add(origin,next),move:origin};
    const plan=sameDayHaul(dates,K.add(origin,due));
    const assessment=K.assess(plan);
    const missing=[];
    if(due>old)missing.push("Old-home access has ended");
    if(due<next)missing.push("New-home access hasn’t started");
    A.equal(assessment.tasks[0].issue,missing.length?missing.join("; "):null);
    A.equal(assessment.conflicts.length,missing.length?1:0);
    A.equal(K.calendar(plan,stamp).includes("SUMMARY:Move sofa door to door"),!missing.length);
    cases++;
  }
  A.equal(cases,441);
});
test("a transfer is a single task in CSV, calendar and JSON; closing it does not erase its access record",()=>{
  const plan=sameDayHaul({oldKey:"2027-06-16",newKey:"2027-06-19",move:"2027-06-18"},"2027-06-18");
  const csv=K.csv(plan);
  A.equal(csv.split("\r\n").filter(Boolean).length,2);
  A.match(csv,/"Both homes".*"Old-home access has ended; New-home access hasn’t started"/);
  A.equal(K.calendar(plan,stamp).match(/BEGIN:VEVENT/g).length,3);
  plan.tasks[0].done=true;
  A.equal(K.assess(plan).conflicts.length,0);
  A.match(K.csv(plan),/"Done","Old-home access has ended; New-home access hasn’t started"/);
  plan.dates.oldKey=plan.dates.newKey="2027-06-18";
  A.doesNotMatch(K.calendar(plan,stamp),/SUMMARY:Move sofa/);
  plan.tasks[0].done=false;
  A.equal(K.calendar(plan,stamp).match(/SUMMARY:Move sofa door to door/g).length,1);
  A.match(K.calendar(plan,stamp),/DESCRIPTION:Both homes/);
});
test("encode on save uses the original format unless a task requires both homes",()=>{
  const original=p();
  A.deepEqual(JSON.parse(K.serializePlan(original)),original);
  const plan=sameDayHaul(original.dates,original.dates.move);
  const saved=JSON.parse(K.serializePlan(plan));
  A.equal(saved.schema,2);A.equal(saved.tasks[0].place,"both");
  A.equal(K.normalizePlan(saved).tasks[0].place,"both");
  plan.tasks[0].place="pickup";
  A.equal(JSON.parse(K.serializePlan(plan)).schema,1);
  A.throws(()=>K.normalizePlan({...saved,schema:3}));
  for(const invalid of [{place:"other"},{place:["both"]},{anchor:["fixed"]}])
    A.throws(()=>K.normalizePlan({...saved,tasks:[{...saved.tasks[0],...invalid}]}));
});
