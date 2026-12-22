"use strict";
const A=require("node:assert/strict"), fs=require("node:fs"), path=require("node:path");
const {pathToFileURL}=require("node:url");

async function verifySharedAccess(page, local, audit=null){
  let checks=0;
  const key=async(id,value)=>{await page.locator("#"+id).fill(value);await page.locator("#"+id).press("Tab");};
  const expect=(condition,label)=>{A.ok(condition,label);checks++;};
  const button=name=>page.getByRole("button",{name,exact:true});
  const title="Move sofa door to door";
  const row=page.locator(".task-row").filter({has:page.getByRole("heading",{name:title,exact:true,includeHidden:true})});
  async function grab(name){
    const [download]=await Promise.all([page.waitForEvent("download"),button(name).click()]);
    return fs.readFileSync(await download.path(),"utf8");
  }
  await page.goto(pathToFileURL(path.resolve(local)).href);
  await button("Start blank").click();
  await key("newKey","2028-03-02"); await key("oldKey","2028-02-28"); await key("move","2028-02-29");
  await button("Add task").click();
  const place=page.getByLabel("Needs access to");
  expect(await place.getByRole("option",{name:"Both homes",exact:true}).count()===1,"editor offers a task requiring both keys");
  await page.getByLabel("Task name").fill(title);
  await place.selectOption("both");
  const tip=page.locator("#bothHint");
  expect(await tip.isVisible() && (await tip.innerText()).includes("No shared day"),"gap hint explains no date can work without a change");
  expect((await tip.innerText()).includes("separate pickup and delivery"),"gap hint offers a real alternative");
  expect(await place.getAttribute("aria-describedby")==="bothHint","help is associated with the selection");
  if(audit)await audit("no shared day in task editor");
  await place.selectOption("any"); expect(await tip.isHidden(),"no irrelevant warning for tasks that need no keys");
  await place.selectOption("both");
  await button("Save task").click();
  expect(await row.count()===1,"one transfer is one task");
  expect((await row.locator(".access-note").innerText())==="Old-home access has ended; New-home access hasn’t started","both missing keys reported in the gap");
  await button("Needs attention").click(); expect(await row.isVisible(),"gap task is flagged");
  let csv=await grab("Download CSV"),ics=await grab("Download calendar");
  expect(csv.split("\r\n").filter(Boolean).length===2 && csv.includes('"Both homes"'),"one labelled CSV row");
  expect(csv.includes("Old-home access has ended; New-home access hasn’t started"),"CSV explains both missing keys");
  expect(!ics.includes(title),"impossible trip is omitted from calendar");
  await key("move","2028-02-28");
  expect((await row.locator(".access-note").innerText())==="New-home access hasn’t started","pickup alone is not enough");
  await key("move","2028-03-02");
  expect((await row.locator(".access-note").innerText())==="Old-home access has ended","delivery alone is not enough");
  await key("oldKey","2028-03-02");
  expect(!(await row.isVisible()),"same-day handover clears the attention queue");
  await button("All").click();expect(await row.locator(".access-note").count()===0,"date endpoints are inclusive");
  await button("Edit "+title).click();
  expect(await place.inputValue()==="both","edit retains both access requirements");
  expect((await tip.innerText()).includes("2 Mar 2028") && (await tip.innerText()).includes("handover times"),"same-day hint names date and time limitation");
  await page.keyboard.press("Escape");
  ics=await grab("Download calendar");
  expect((ics.match(/SUMMARY:Move sofa door to door/g)||[]).length===1 && /DTSTART;VALUE=DATE:20280302/.test(ics),"possible transfer is exported once");
  expect(ics.includes("DESCRIPTION:Both homes"),"calendar keeps the access requirement");
  const saved=await grab("Save plan"), parsed=JSON.parse(saved);
  expect(parsed.schema===2 && parsed.tasks.length===1 && parsed.tasks[0].place==="both","JSON preserves the dual access requirement");
  await button("Start blank").click();
  await page.locator("#planFile").setInputFiles({name:"roundtrip.json",mimeType:"application/json",buffer:Buffer.from(saved)});
  await row.waitFor({state:"visible"});
  expect((await row.locator(".place").innerText())==="Both homes","saved transfer reopens as both homes");
  await key("oldKey","2028-03-05");
  await button("Edit "+title).click();
  if(audit)await audit("shared date range in task editor");
  const range=await tip.innerText();
  expect(range.includes("2 Mar 2028") && range.includes("5 Mar 2028"),"shared window shown with both boundaries");
  await page.keyboard.press("Escape");
  await key("oldKey","2028-03-01"); // adjacent key dates, no full gap, still no same-day access
  expect(await row.locator(".access-note").isVisible(),"adjacent dates still block a direct transfer");
  await row.getByRole("checkbox").check();
  expect((await row.locator(".access-note").innerText()).startsWith("Past access conflict:"),"done preserves the explanation");
  await button("Needs attention").click();expect(!(await row.isVisible()),"done is not an outstanding conflict");
  await page.emulateMedia({media:"print"});expect(await row.isVisible(),"print checklist retains the hidden completed transfer");
  await page.emulateMedia({media:"screen"});await button("All").click();
  await button("Edit "+title).click();await place.selectOption("pickup");await button("Save task").click();
  expect(JSON.parse(await grab("Save plan")).schema===1,"plans without both homes stay compatible with older copies");
  return checks;
}
module.exports={verifySharedAccess};
if(require.main===module){
  (async()=>{
    const type=process.env.BROWSER||"chromium";
    const launched=await require("playwright")[type].launch({headless:true,...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{}),...(type==="chromium"?{args:["--no-sandbox"]}:{})});
    try{
      const ctx=await launched.newContext({offline:true,acceptDownloads:true,viewport:{width:375,height:760}});
      const outgoing=[],errors=[];
      ctx.on("request",r=>{if(/^https?:/.test(r.url()))outgoing.push(r.url());});
      const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));
      page.setDefaultTimeout(5500);
      const n=await verifySharedAccess(page,process.argv[2]||path.join(__dirname,"..","dist","KeyspanAtlas.html"));
      A.deepEqual(outgoing,[]);A.deepEqual(errors,[]);
      console.log(n+" shared-access checks, no HTTP requests or page errors on "+type+" "+launched.version()+".");
    }finally{await launched.close();}
  })().catch(e=>{console.error(e);process.exitCode=1;});
}
