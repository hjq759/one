import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const base=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const root=path.join(base,'voice-lab');
const shots=path.join(base,'.voice-lab-preview','screenshots');
await fs.mkdir(shots,{recursive:true});
const server=http.createServer(async(req,res)=>{
 try{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(pathname.startsWith('/api/')){res.writeHead(404,{'Content-Type':'application/json'});res.end('{"error":"No local backend in static preview"}');return}
 let file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)&&file!==root)throw Error('path');
 const data=await fs.readFile(file);res.setHeader('Content-Type',({'html':'text/html; charset=utf-8','js':'text/javascript; charset=utf-8','css':'text/css; charset=utf-8'})[file.split('.').at(-1)]||'text/plain');res.end(data);
 }catch{res.writeHead(404);res.end('Not found')}
});
await new Promise(r=>server.listen(8841,'127.0.0.1',r));
const browser=spawn(process.env.EDGE_PATH||'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=9347','--remote-allow-origins=*','--user-data-dir='+path.join(base,'.voice-lab-preview','browser-profile'),'about:blank'],{stdio:'ignore',windowsHide:true});
let ws;
try{
 let targets;
 for(let i=0;i<20;i++){try{targets=await(await fetch('http://127.0.0.1:9347/json',{signal:AbortSignal.timeout(500)})).json();break}catch{await new Promise(r=>setTimeout(r,100))}}
 if(!targets)throw Error('Browser did not start');
 const tab=targets.find(t=>t.type==='page');ws=new WebSocket(tab.webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
 let seq=0;const pending=new Map();const errors=[];
 ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result)}}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);else if(m.method==='Runtime.exceptionRevoked'){const i=errors.findIndex(e=>e.exceptionId===m.params.exceptionId);if(i>=0)errors.splice(i,1)}};
 const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 const evaluate=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text+' '+r.exceptionDetails.exception?.description);return r.result.value};
 const wait=async expression=>{for(let i=0;i<100;i++){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,50))}throw Error('Wait failed: '+expression)};
 const click=sel=>evaluate('document.querySelector('+JSON.stringify(sel)+').click()');
 await cdp('Runtime.enable');await cdp('Page.enable');
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
 await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await cdp('Page.navigate',{url:'http://127.0.0.1:8841/'});
 try{await wait('typeof PageMock!=="undefined" && typeof pageOnlyMock!=="undefined" && pageOnlyMock')}catch(e){console.log(await evaluate('({url:location.href,body:document.body.innerText.slice(0,1000),pageMock:typeof PageMock,mock:typeof pageOnlyMock})'));console.log(errors);throw e}
 await evaluate('localStorage.removeItem("course_trials");rows=[];render();window.speechSynthesis.speak=()=>{}'); // Isolated test profile only; keep mock response active without audible output.
 assert.equal(await evaluate('document.querySelectorAll("[id]").length===new Set([...document.querySelectorAll("[id]")].map(x=>x.id)).size'),true,'unique IDs');
 const originalIds=["connection","learnTitle","learnScenario","learnPlay","learnNext","learnReset","learnSteps","learnAState","learnADesc","learnBState","learnBDesc","learnWhyTitle","learnWhy","evidenceTitle","probe","probeResult","hostHelp","experiment","mode","strategy","timeout","state","start","end","mic","micStatus","error","chat","text","send","demo","manualPause","manualResume","manualCancel","mockPanel","script","inject","scenario","truth","source","order","next","trial","outcome","correct","note","finish","json","csv","clear","stats","timeline","diagnostic"];
 assert.equal(await evaluate(JSON.stringify(originalIds)+'.every(id=>document.getElementById(id))'),true,'preserve original IDs');
 assert.equal(await evaluate('document.getElementById("view-home").hidden'),false,'experience opens first');
 assert.equal(await evaluate('document.getElementById("view-records").hidden&&document.getElementById("view-learn").hidden&&document.getElementById("view-settings").hidden'),true,'secondary tools are separate');
 await click('[data-view="learn"]');
 await click('#learnNext');await click('#learnNext');await click('#learnNext');
 assert.equal(await evaluate('document.getElementById("learnBState").textContent'),'接着讲');
 await evaluate('document.getElementById("learnScenario").value="misread";document.getElementById("learnScenario").dispatchEvent(new Event("change"))');
 await click('#learnNext');await click('#learnNext');await click('#learnNext');
 assert.equal(await evaluate('document.getElementById("learnBState").textContent'),'错误恢复');
 await evaluate('document.getElementById("learnScenario").value="ack";document.getElementById("learnScenario").dispatchEvent(new Event("change"))');
 const shot=async name=>{const r=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await fs.writeFile(path.join(shots,name),Buffer.from(r.data,'base64'))};
 await click('[data-view="home"]');
 await shot('desktop.png');
 await click('#presentToggle');assert.equal(await evaluate('getComputedStyle(document.getElementById("experiment")).display'),'none');
 await click('#learnNext');await click('#learnNext');await click('#learnNext');await shot('classroom.png');
 await evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))');
 assert.equal(await evaluate('document.body.classList.contains("presentation-mode")'),false);
 await click('[data-strategy="two"]');await click('#start');await wait('rid!==null');
 assert.equal(await evaluate('document.querySelector("[data-strategy=direct]").disabled'),true,'strategy locked during session');
 await click('[data-view="records"]');
 await click('#trial');await click('[data-view="home"]');await click('[data-sample="0"]');await wait('events.some(e=>e.type==="resume")');await click('[data-view="records"]');
 assert.equal(await evaluate('document.getElementById("liveDecision").querySelector("strong").textContent'),'恢复原回答');
 await evaluate('document.getElementById("outcome").value="success";document.getElementById("correct").checked=true');await click('#finish');
 assert.equal(await evaluate('Metrics.csv(rows).startsWith("trial_id,session_id")'),true,'CSV export stays compatible');assert.equal(await evaluate('rows.length'),1);assert.equal(await evaluate('rows[0].cancelled'),false);
 await evaluate('document.getElementById("truth").value="interrupt"');await click('#trial');await click('[data-view="home"]');await click('[data-sample="1"]');await wait('trial?.cancelled');await click('[data-view="records"]');
 assert.equal(await evaluate('document.getElementById("liveDecision").querySelector("strong").textContent'),'B策略：确认后取消旧回答');
 await evaluate('document.getElementById("outcome").value="success";document.getElementById("correct").checked=true');await click('#finish');
 await click('#end');await wait('sid===null');
 await click('[data-view="home"]');await click('[data-strategy="direct"]');await click('#start');await wait('rid!==null');await click('#inject');await wait('events.some(e=>e.type==="cancel")');
 assert.equal(await evaluate('events.some(e=>e.type==="pause")'),false,'direct does not pause');
 assert.equal(await evaluate('document.getElementById("liveDecision").querySelector("strong").textContent'),'A策略：直接取消旧回答');
 await click('#end');await evaluate('document.getElementById("mode").value="real";document.getElementById("mode").dispatchEvent(new Event("change"))');
 assert.equal(await evaluate('getComputedStyle(document.querySelector(".mock-only")).display'),'none');
 await wait('document.getElementById("readyStatus").textContent.includes("尚未就绪")');
 assert.equal(await evaluate('document.getElementById("start").disabled'),true,'unconfigured real mode cannot start');
 await evaluate('document.getElementById("mode").value="mock";document.getElementById("mode").dispatchEvent(new Event("change"));document.getElementById("experiment").scrollIntoView()');
 await shot('experiment.png');
 await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await evaluate('window.scrollTo(0,0)');await shot('mobile.png');
 assert.equal(await evaluate('document.documentElement.scrollWidth<=window.innerWidth'),true,'mobile no horizontal overflow');
 assert.deepEqual(errors,[],'no uncaught browser errors');
 console.log(JSON.stringify({passed:['Original control IDs retained','Four-step teaching and recognition failure example','Classroom mode and Escape','Two-stage acknowledgement resumes','Two-stage request cancels','Direct strategy cancels without pause','Trial saving and grouped results','Real mode hides mock text controls','Mobile viewport without horizontal overflow','No uncaught browser errors'],screenshots:shots},null,2));
}finally{if(ws){try{ws.send(JSON.stringify({id:99999,method:'Browser.close'}))}catch{}ws.close()}browser.kill();server.close()}

