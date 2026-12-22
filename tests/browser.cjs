"use strict";
const fs=require("node:fs"), os=require("node:os"), path=require("node:path"), {pathToFileURL}=require("node:url"), A=require("node:assert/strict");
const {chromium}=require("playwright"), K=require("../src/core.js");
const axe=require.resolve("axe-core");
const assetDir=path.join(__dirname,"..","assets");
const input=process.argv[2]||path.join(__dirname,"..","dist","KeyspanAtlas.html");
let checks=0;
function check(v,msg){A.ok(v,msg);checks++;}
function equal(a,b,msg){A.equal(a,b,msg);checks++;}
function match(a,b,msg){A.match(a,b,msg);checks++;}
async function a11y(page,label){
  await page.addScriptTag({path:axe}).catch(()=>{});
  // Browser automation can inspect the document without changing the offline app.
  const result=await page.evaluate(async()=>{
    if(!window.axe)return null;
    const result=await window.axe.run();return result.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}));
  });
  check(result!==null,label+" axe loaded");
  equal(JSON.stringify(result),"[]",label+" axe violations");
}
async function run(){
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),"keyspan-qa-"));
  const local=path.join(temp,"from-download.html");fs.copyFileSync(input,local);
  const browser=await chromium.launch({...process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{},headless:true,args:["--no-sandbox"]});
  const c=await browser.newContext({offline:true,viewport:{width:1440,height:1060},acceptDownloads:true,bypassCSP:true});
  const page=await c.newPage(), errors=[], requests=[];
  c.on("request",r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
  c.on("page",p=>p.on("pageerror",e=>errors.push(e.message)));
  page.on("pageerror",e=>errors.push(e.message));
  const load=()=>page.goto(pathToFileURL(local).href);
  const row=title=>page.locator(".task-row").filter({has:page.getByRole("heading",{name:title,exact:true})});
  const click=name=>page.getByRole("button",{name,exact:true}).click();
  async function grab(name){
    const [d]=await Promise.all([page.waitForEvent("download"),click(name)]);
    return {name:d.suggestedFilename(),text:fs.readFileSync(await d.path(),"utf8")};
  }
  async function open(contents,type="application/json"){
    await page.locator("#planFile").setInputFiles({name:"fixture.json",mimeType:type,buffer:Buffer.from(contents)});
  }
  try {
    await load();
    equal(await page.title(),"Keyspan Atlas · Moving timeline");
    equal(await page.locator(".task-row").count(),8);
    match(await page.locator("#summary").innerText(),/2 days.*Neither home is accessible.*17 Jun to 18 Jun/s);
    match(await page.locator("#summary").innerText(),/New home only.*Tasks to reschedule\s+1/s);
    match(await row("Collect the last boxes").innerText(),/18 Jun.*Old-home access has ended/s);
    match(await row("Confirm the lift booking").innerText(),/17 Jun.*Fixed date/s);
    equal(await page.locator("#taskCount").innerText(),"8 / 8 SHOWN");
    await a11y(page,"desktop start");
    if(process.env.KEYSPAN_RENDER){
      await page.screenshot({path:path.join(assetDir,"moving-window.jpg"),type:"jpeg",quality:85});
      await page.screenshot({path:path.join(assetDir,"social-preview.jpg"),type:"jpeg",quality:88,clip:{x:80,y:120,width:1280,height:640}});
    }
    await page.keyboard.press("Tab");
    equal(await page.evaluate(()=>document.activeElement.textContent),"Skip to plan");
    await page.keyboard.press("Enter");
    equal(new URL(page.url()).hash,"#board");
    await click("Needs attention");
    equal(await page.locator(".task-row:visible").count(),1);
    match(await page.locator(".task-row:visible").innerText(),/Collect the last boxes/);
    await a11y(page,"attention view");
    await click("Done");equal(await page.locator(".task-row:visible").count(),1);
    match(await page.locator(".task-row:visible").innerText(),/Book utility transfer/);
    await click("Open");equal(await page.locator(".task-row:visible").count(),7);
    await click("All");equal(await page.locator(".task-row:visible").count(),8);
    const ws=[300,320,340,360,375,390,414,480,520,600,679,680,681,700,767,800,899,900,901,1024,1280,1440];
    for(const width of ws){
      await page.setViewportSize({width,height:960});
      const state=await page.evaluate(()=>({
        x:document.documentElement.scrollWidth,
        inside:Array.from(document.querySelectorAll(".date-card input,.time-line,.insight,.tasks-pane,#addTask,.map-tip")).every(el=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1;})
      }));
      check(state.x<=width,"page overflow at "+width);
      check(state.inside,"clipped control at "+width);
    }
    await page.setViewportSize({width:390,height:844});
    await a11y(page,"mobile start");
    if(process.env.KEYSPAN_RENDER)await page.screenshot({path:path.join(assetDir,"mobile.jpg"),type:"jpeg",quality:82,fullPage:true});
    await click("Add task");
    check(await page.locator("#taskDialog").isVisible(),"editor opened");
    equal(await page.evaluate(()=>document.activeElement.id),"taskTitle");
    await a11y(page,"mobile editor");
    await page.keyboard.type("Pack proof of address");
    await page.locator("#taskPlace").selectOption("dropoff");
    await page.locator("#taskAnchor").selectOption("fixed");
    check(await page.locator("#taskFixed").isVisible(),"fixed date visible");
    check(await page.locator("#taskOffset").isHidden(),"offset disabled");
    await page.locator("#taskFixed").fill("2027-06-18");
    await page.locator("#taskNote").fill("Keep it in the top bag.");
    await click("Save task");
    check(await page.locator("#taskDialog").isHidden(),"editor saved");
    match(await row("Pack proof of address").innerText(),/18 Jun.*Keep it in the top bag.*New-home access hasn’t started/s);
    match(await page.locator("#summary").innerText(),/Tasks to reschedule\s+2/);
    await click("Edit Pack proof of address");
    await page.keyboard.press("Escape");check(await page.locator("#taskDialog").isHidden(),"escape closed editor");
    await click("Edit Pack proof of address");
    await page.locator("#taskFixed").fill("2027-06-20");
    await click("Save task");
    match(await row("Pack proof of address").innerText(),/20 Jun/);
    check(!(await row("Pack proof of address").innerText()).includes("hasn’t started"),"moving task cleared warning");
    await row("Pack proof of address").getByRole("checkbox").check();
    equal(await row("Pack proof of address").getByRole("checkbox").isChecked(),true);
    await click("Done");
    equal(await page.locator(".task-row:visible").count(),2);
    await row("Pack proof of address").getByRole("checkbox").click();
    equal(await page.locator(".task-row:visible").count(),1);
    await click("All");
    await click("Edit Pack proof of address");await click("Delete task");
    equal(await page.locator(".task-row").count(),8);
    const csv=await grab("Download CSV");equal(csv.name,"keyspan-atlas-checklist.csv");
    equal(csv.text,K.csv(K.example()));
    match(csv.text,/Old-home access has ended/);
    const ics=await grab("Download calendar");
    equal(ics.name,"keyspan-atlas-calendar.ics");
    equal(ics.text.match(/BEGIN:VEVENT/g).length,9);
    check(!/Collect the last boxes|Book utility transfer/.test(ics.text),"invalid/completed are skipped");
    match(await page.locator("#notice").textContent(),/1 task with access conflicts omitted/);
    await page.setViewportSize({width:1440,height:1100});
    await page.locator("#move").fill("2027-06-17");await page.locator("#move").dispatchEvent("change");
    match(await row("Collect the last boxes").innerText(),/16 Jun/);
    check(!(await row("Collect the last boxes").innerText()).includes("access has ended"),"moving cleared");
    match(await row("Confirm the lift booking").innerText(),/17 Jun.*Fixed date/s);
    match(await page.locator("#summary").innerText(),/Neither home.*Access on move day\s+Neither home/s);
    await page.locator("#newKey").fill("2027-06-14");await page.locator("#newKey").dispatchEvent("change");
    match(await page.locator("#summary").innerText(),/3 days.*Both homes are accessible/s);
    await a11y(page,"overlap view");
    await page.locator("#planName").fill("Updated moving plan");
    const json=await grab("Save plan");equal(json.name,"keyspan-atlas-plan.json");
    const j=K.normalizePlan(JSON.parse(json.text));equal(j.name,"Updated moving plan");equal(j.dates.move,"2027-06-17");
    await click("Start blank");equal(await page.locator(".task-row").count(),0);
    await open(json.text);await page.waitForFunction(()=>document.querySelector("#planName").value==="Updated moving plan");equal(await page.locator("#planName").inputValue(),"Updated moving plan");
    match(await row("Collect the last boxes").innerText(),/16 Jun/);
    await open("not json");await page.waitForFunction(()=>document.querySelector("#notice").textContent.includes("not valid JSON"));match(await page.locator("#notice").textContent(),/not valid JSON/);
    equal(await page.locator("#planName").inputValue(),"Updated moving plan");
    await open(" ".repeat(301000));await page.waitForFunction(()=>document.querySelector("#notice").textContent.includes("too large"));match(await page.locator("#notice").textContent(),/too large/);
    await page.locator("#planName").fill("Local changes");
    await click("Load example");check(await page.locator("#replaceDialog").isVisible(),"confirmation shown");
    await a11y(page,"replace confirmation");
    await click("Keep working");equal(await page.locator("#planName").inputValue(),"Local changes");
    await click("Load example");await click("Replace plan");equal(await page.locator("#planName").inputValue(),"The Oak Street move");
    const hostile=K.example();hostile.tasks[1].title="<img src=x onerror=alert(1)>";
    await open(JSON.stringify(hostile));await row(hostile.tasks[1].title).waitFor({state:"visible"});equal(await page.locator("#taskList img").count(),0);
    check(await row(hostile.tasks[1].title).isVisible(),"markup displayed as literal");
    await click("Load example");
    await click("Needs attention");
    equal(await page.locator(".task-row:visible").count(),1);
    await page.emulateMedia({media:"print"});equal(await page.locator(".task-row:visible").count(),8);
    const pdf=process.env.KEYSPAN_RENDER?path.join(temp,"checklist.pdf"):path.join(temp,"test.pdf");
    await page.pdf({path:pdf,format:"A4",printBackground:true});
    check(fs.statSync(pdf).size>12000,"PDF generated");
    if(process.env.KEYSPAN_RENDER){
      const {execFileSync}=require("node:child_process");
      const printed=execFileSync("pdftotext",[pdf,"-"],{encoding:"utf8"});
      for(const task of K.example().tasks)match(printed,new RegExp(task.title));
      check(fs.existsSync(path.join(assetDir,"moving-window.jpg")),"desktop screenshot");
    }
    await page.emulateMedia({media:"screen"});
    await page.setViewportSize({width:1440,height:1150});
    if(process.env.KEYSPAN_RENDER){
      await page.locator(".tasks-pane").screenshot({path:path.join(assetDir,"checklist.jpg"),type:"jpeg",quality:84});
    }
    await click("Start blank");
    equal(await page.locator(".task-row").count(),0);
    await a11y(page,"empty plan");
    const touch=await browser.newContext({offline:true,isMobile:true,hasTouch:true,viewport:{width:375,height:812}});
    const mobile=await touch.newPage();await mobile.goto(pathToFileURL(local).href);
    await mobile.getByRole("button",{name:"Add task"}).tap();
    check(await mobile.getByRole("dialog").isVisible(),"touch opens task editor");
    await mobile.getByRole("button",{name:"Cancel"}).tap();
    check(await mobile.getByRole("dialog").isHidden(),"touch closes task editor");
    await touch.close();
    const sharedChecks=await require("./shared-access.cjs").verifySharedAccess(page,local,label=>a11y(page,label));
    checks+=sharedChecks;
    equal(requests.length,0,"network requests");
    equal(errors.length,0,"uncaught errors");
    console.log(checks+" offline Chromium checks passed ("+ws.length+" widths, 9 axe scans).");
  }finally{await c.close();await browser.close();fs.rmSync(temp,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
