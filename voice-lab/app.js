const $=id=>document.getElementById(id);
let sid=null,config=null,cursor=0,events=[],rows=[],trial=null,serial=0;
let input=null,stream=null,worklet=null,output=null,playing=new Set(),next=0,rid=null,finished=false;
let pollTimer=null,uploading=false,frames=[],sessionEpoch=0,mockUtter=null;
const hosted=location.hostname.endsWith('.github.io');
let pageOnlyMock=hosted;
const localApi='http://127.0.0.1:8765';
let transportMode='mock';
const names={session_started:'会话已开始',text:'收到回答文字',partial:'正在转写',pause_ack:'浏览器已暂停',resume_ack:'已请求恢复播放',software_stop:'已执行软件停止',dropped_frames:'上传积压，已丢弃音频帧',vad_onset:'检测到用户讲话',pause:'已请求暂停',resume:'恢复原回答',cancel:'取消旧回答',
 decision:'判断完成',decision_wait:'证据不足，继续等待',decision_timeout:'判断超时，恢复播放',transcript:'收到识别文字',
 response_start:'新回复开始',generation_finished:'生成完成',playback_finished:'播放完成',
 stale_result:'已丢弃过期结果',error:'服务错误',speech_unrecognized:'模拟模式无法识别真人语音'};
const acts={feedback:'附和',ignore:'无需回应',request:'新请求',replace:'替换请求',
 correct:'纠正',stop:'停止',resume:'继续原回答',followup:'接续回答',clarify_unit:'需要澄清'};
const reasons={'brief acknowledgement':'简短附和','direct stop':'明确要求停止',
 'explicit replacement with a request':'明确替换原请求','robot vocative':'直接称呼机器人',
 'imperative task':'发现任务指令','question or directive':'发现问题或指令',
 'no addressed task':'未发现明确请求','resume the prior task':'要求继续原任务',
 'human vocative or reported speech':'称呼他人或转述','peer conversation or errand':'可能在与他人交谈'};
function notice(s){$('error').textContent=s}
async function api(path,data={}){
 if(pageOnlyMock&&transportMode==='mock'&&path!=='probe')return PageMock.call(path,{session_id:sid,...data});
 const base=hosted?localApi:'';
 const r=await fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session_id:sid,...data}),signal:AbortSignal.timeout(8000)});
 const j=await r.json();if(!r.ok)throw Error(j.error||'请求失败');return j;
}
function log(type,details={}){
 const e={type,t:performance.now(),response_id:rid,trial_id:trial?.trial_id??null,...details};
 events.push(e);if(events.length>5000)events.shift();
 if(trial){trial.events.push(e);if(type==='cancel')trial.cancelled=true;
  if(type==='decision_timeout')trial.timeouts++;if(type==='error')trial.errors++;if(type==='stale_result')trial.stale++}
 const li=document.createElement('li');li.textContent=Math.round(e.t)+' ms · '+(names[type]||type)
  +(details.act?' · '+(acts[details.act]||'需要澄清'):'')
  +(details.reason?' · '+(reasons[details.reason]||(type==='decision'?'该模块提供了英文依据':details.reason)):'');
 $('timeline').append(li);while($('timeline').children.length>100)$('timeline').firstChild.remove();
 window.dispatchEvent(new CustomEvent('voice-lab:event',{detail:e}));
}
function chat(label,text){let p=document.createElement('p');p.textContent=label+' · '+text;$('chat').append(p);return p}
let replyNode=null;
function stopAudio(){for(const s of playing){try{s.stop()}catch{}}playing.clear();next=0;
 if(output?.state==='suspended')output.resume().catch(()=>{});
 if(mockUtter){mockUtter=null;window.speechSynthesis?.cancel();window.speechSynthesis?.resume()}}
function finishPlayback(id){
 if(sid&&rid===id&&finished&&!playing.size&&!mockUtter){
  api('played',{response_id:id}).catch(()=>{});rid=null;$('state').textContent='监听';
 }
}
function handle(e){
 if(e.type==='audio'){
  if(e.response_id!==rid||!output){log('stale_result',{response_id:e.response_id,kind:'audio'});return}
  const raw=atob(e.pcm),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  const pcm=new Int16Array(bytes.buffer),buf=output.createBuffer(1,pcm.length,16000),d=buf.getChannelData(0);
  for(let i=0;i<pcm.length;i++)d[i]=pcm[i]/32768;
  const at=Math.max(output.currentTime+(next===0?.18:.025),next);
  if(at-output.currentTime>12){notice('播放缓冲达到上限，会话已停止');end();return}
  const s=output.createBufferSource();s.buffer=buf;s.connect(output.destination);playing.add(s);
  s.onended=()=>{playing.delete(s);finishPlayback(e.response_id)};next=at+buf.duration;s.start(at);return;
 }
 if(e.type==='response_start'){stopAudio();rid=e.response_id;finished=false;replyNode=chat('AI','');$('state').textContent='生成'}
 if(e.type==='text'&&e.response_id===rid&&replyNode)replyNode.textContent='AI · '+e.text;
 else if(e.type==='text'){log('stale_result',{response_id:e.response_id,kind:'text'});return}
 if(e.type==='transcript')chat('用户',e.text);
 if(e.type==='partial')$('state').textContent='正在转写 · '+e.text;
 if(e.type==='pause'&&e.response_id===rid){
  const pausedId=rid;
  window.speechSynthesis?.pause();$('state').textContent='暂停待判断';
  output?.suspend().then(()=>log('pause_ack',{response_id:pausedId})).catch(()=>notice('暂停播放失败'));
 }
 if(e.type==='resume'&&e.response_id===rid){output?.resume().catch(()=>{});window.speechSynthesis?.resume();$('state').textContent='恢复';log('resume_ack')}
 if(e.type==='cancel'&&e.response_id===rid){stopAudio();rid=null;finished=false;$('state').textContent='已取消，监听';log('software_stop',{response_id:e.response_id});
  if(trial?.onset!=null)trial.software_stop_ms=performance.now()-trial.onset}
 if(e.type==='generation_finished'&&e.response_id===rid){
  finished=true;
  if(config.mode==='mock'&&window.speechSynthesis&&replyNode){
   const u=new SpeechSynthesisUtterance(replyNode.textContent.replace(/^AI · /,''));u.lang='zh-CN';mockUtter=u;
   u.onend=()=>{if(mockUtter===u){mockUtter=null;finishPlayback(e.response_id)}};
   u.onerror=()=>{if(mockUtter===u){mockUtter=null;finishPlayback(e.response_id)}};
   speechSynthesis.resume();speechSynthesis.speak(u);
  }else finishPlayback(e.response_id);
  $('state').textContent='播放';
 }
 if(e.type==='error')notice(e.reason||'服务错误');
 if(e.type==='decision')$('state').textContent=['ignore','feedback'].includes(e.act)?'判断完成，继续监听':'判断完成';
 if(e.type==='vad_onset'&&rid)$('state').textContent='检测到讲话';
 const clean={...e};delete clean.pcm;
 log(e.type,{...clean,server_t_ms:e.t_ms,t:performance.now()});
 if(trial){
  const t=performance.now();
  if(e.type==='pause')trial.pause_start=t;
  if(['resume','cancel'].includes(e.type)&&trial.pause_start!=null){trial.pause_ms=(trial.pause_ms??0)+t-trial.pause_start;trial.pause_start=null}
  if(e.type==='decision'){trial.decision_ms=e.compute_ms??null;
   if(trial.onset!=null)trial.onset_to_decision_ms=t-trial.onset;}
  if(e.type==='vad_onset')trial.onset=t;
  if(e.type==='cancel')trial.cancelled=true;
  if(e.type==='pause')trial.pause_count++;
 }
 $('diagnostic').textContent=JSON.stringify(events.slice(-15),null,2);
}
async function poll(epoch){
 if(!sid||epoch!==sessionEpoch)return;
 try{const r=await api('events',{after:cursor});if(epoch!==sessionEpoch)return;
  for(const e of r.events){cursor=Math.max(cursor,e.seq);handle(e)}
 }catch(e){notice('连接中断，已结束会话');await end();return}
 pollTimer=setTimeout(()=>poll(epoch),100);
}
function controls(active){
 for(const id of ['mode','strategy','timeout'])$(id).disabled=active;
 $('start').disabled=active;$('end').disabled=!active;$('mic').disabled=!active;
 $('send').disabled=$('demo').disabled=$('inject').disabled=!active||config?.mode!=='mock';
 $('mockPanel').hidden=$('mode').value!=='mock';
 manualControls();
}
function manualControls(){for(const id of ['manualPause','manualResume','manualCancel'])$(id).disabled=!sid||!!trial}
for(const [id,action] of [['manualPause','pause'],['manualResume','resume'],['manualCancel','cancel']]){
 $(id).onclick=()=>api('control',{action}).catch(e=>notice(e.message));
}
$('start').onclick=async()=>{
 try{
  notice('');transportMode=$('mode').value;const r=await api('start',{mode:transportMode,strategy:$('strategy').value,timeout:Number($('timeout').value)});
  sid=r.session_id;config=r.config;cursor=0;events=[];$('timeline').replaceChildren();$('chat').replaceChildren();
  output=new AudioContext();await output.resume();sessionEpoch++;controls(true);$('state').textContent='监听';poll(sessionEpoch);
 }catch(e){notice(e.message)}
};
async function end(){
 const old=sid;sid=null;sessionEpoch++;clearTimeout(pollTimer);
 release();stopAudio();rid=null;const closingOutput=output;output=null;
 try{if(closingOutput&&closingOutput.state!=='closed')await closingOutput.close()}catch{}
 if(old)try{await api('control',{session_id:old,action:'end'})}catch{}
 $('state').textContent='空闲';controls(false);
}
$('end').onclick=end;
function release(){
 if(worklet){worklet.disconnect();worklet=null}
 if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;
 if(input){input.close();input=null}frames=[];uploading=false;
 $('micStatus').textContent='麦克风关闭';$('mic').textContent='启用麦克风';
}
async function upload(epoch){
 if(uploading||!sid)return;uploading=true;
 try{
  while(frames.length&&sid&&epoch===sessionEpoch){
   const batch=frames.splice(0,5),bytes=new Uint8Array(batch.length*640);
   batch.forEach((f,i)=>bytes.set(f,i*640));
   let binary='';for(const b of bytes)binary+=String.fromCharCode(b);
   await api('audio',{pcm:btoa(binary)});
  }
 }catch(e){notice('音频上传失败');await end()}finally{uploading=false}
}
$('mic').onclick=async()=>{
 if(stream){release();return}if(!sid)return;
 const epoch=sessionEpoch;
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
  if(epoch!==sessionEpoch){release();return}
  input=new AudioContext();await input.audioWorklet.addModule('./capture.js');await input.resume();
  const source=input.createMediaStreamSource(stream);worklet=new AudioWorkletNode(input,'capture');
  worklet.port.onmessage=e=>{frames.push(new Uint8Array(e.data));if(frames.length>50){notice('上传积压，已丢弃音频帧');const dropped=frames.length-50;frames.splice(0,dropped);log('dropped_frames',{count:dropped})}upload(epoch)};
  source.connect(worklet);const silent=input.createGain();silent.gain.value=0;worklet.connect(silent);silent.connect(input.destination);
  const s=stream.getAudioTracks()[0].getSettings();
  $('micStatus').textContent='麦克风开启 · 回声消除 '+(s.echoCancellation===true?'已启用':s.echoCancellation===false?'未启用':'未知');
  $('mic').textContent='关闭麦克风';
 }catch(e){release();notice('无法使用麦克风，请检查权限和安全连接')}
};
async function send(text){if(!sid||!text.trim())return;try{await api('text',{text})}catch(e){notice(e.message)}}
$('send').onclick=()=>send($('text').value);
$('demo').onclick=()=>send('机器人，请讲一个声音的故事。');
$('inject').onclick=()=>send($('script').value);
$('mode').onchange=()=>controls(false);
$('probe').onclick=async()=>{
 $('probe').disabled=true;$('probeResult').textContent='正在检查…';
 try{const r=await api('probe');$('probeResult').textContent=Object.entries(r.services).map(([k,v])=>k+' · '+v).join('，')+'。端口检查不验证推理。'}
 catch(e){$('probeResult').textContent='检查失败'}finally{$('probe').disabled=false}
};
async function init(){
 if(hosted){$('hostHelp').hidden=false;$('connection').textContent='网页模拟可用 · 真实模式需连接本机服务';rows=loadRows();render();return}
 try{const response=await fetch('/api/status');if(!response.ok)throw Error('No local backend');const r=await response.json();$('connection').textContent=r.real_configured?'真实服务已配置，连通性待验证':'模拟可用 · 真实服务未配置'}
 catch{pageOnlyMock=true;$('connection').textContent='独立网页模拟可用 · 真实模式需后端'}
 rows=loadRows();render();
}
function loadRows(){try{return JSON.parse(localStorage.getItem('course_trials')||'[]')}catch{return []}}
function render(){
 const groups={};for(const r of rows){const key=r.mode+' / '+r.source+' / '+r.strategy;(groups[key]??=[]).push(r)}
 const root=$('stats');root.replaceChildren();
 if(!rows.length){root.textContent='暂无试验';return}
 const labels={mock:'模拟',real:'真实',simulation:'模拟输入',live:'真人实时',replay:'录音重放',direct:'直接取消',two:'先暂停再判断'};
 const rate=r=>r.denominator?r.numerator+'/'+r.denominator+'（'+(100*r.rate).toFixed(1)+'%）':'未测';
 const ms=r=>r.n?r.ms.toFixed(1)+' ms（'+r.n+' 次）':'未测';
 for(const [key,items] of Object.entries(groups)){
  const s=Metrics.summary(items),card=document.createElement('article'),title=document.createElement('strong');
  title.textContent=key.split(' / ').map(k=>labels[k]||k).join(' · ');card.append(title);
  const list=document.createElement('ul');
  for(const value of ['试验 '+s.total+' 次，失败 '+s.failures+' 次，未测或不确定 '+s.unknown+' 次',
   '误取消率 '+rate(s.false_cancel),'打断成功率 '+rate(s.interruption_success),
   '暂停 '+s.pauses+' 次，附和暂停 '+s.ack_pauses+' 次','暂停时长中位数 '+ms(s.pause_ms),
   '判断计算时间中位数 '+ms(s.decision_ms),'软件停止延迟中位数 '+ms(s.software_stop_ms),
   '超时 '+s.timeouts+' 次，错误 '+s.errors+' 次，丢弃旧结果 '+s.stale+' 次']){
   const li=document.createElement('li');li.textContent=value;list.append(li);
  }
  card.append(list);root.append(card);
 }
}
$('next').onclick=()=>{if(trial)return;if(sid){notice('请先结束会话，再安排下一种策略');return}const prev=rows.at(-1)?.strategy||'two';$('strategy').value=$('order').value==='random'?(Math.random()<.5?'direct':'two'):(prev==='direct'?'two':'direct')};
$('trial').onclick=()=>{
 if(!sid||trial){notice('请先开始会话，结束上一项试验');return}
 if((config.mode==='mock')!==($('source').value==='simulation')){notice('请让试验来源与运行模式一致');return}
 trial={trial_id:globalThis.crypto?.randomUUID?.()??sid+'-'+(++serial),session_id:sid,...config,config:{...config},source:$('source').value,scenario:$('scenario').value,truth:$('truth').value,
  outcome:'unmeasured',correct:false,cancelled:false,pause_ms:null,decision_ms:null,software_stop_ms:null,acoustic_stop_ms:null,
  timeouts:0,errors:0,stale:0,pause_count:0,events:[],start:performance.now()};
 for(const id of ['scenario','truth','source','next'])$(id).disabled=true;
 manualControls();
 $('correct').checked=false;$('outcome').value='unmeasured';$('note').value='';
};
$('finish').onclick=()=>{
 if(!trial)return;
 trial.outcome=$('outcome').value;trial.correct=$('correct').checked;trial.note=$('note').value;
 delete trial.pause_start;delete trial.onset;
 rows.push(trial);trial=null;
 try{localStorage.setItem('course_trials',JSON.stringify(rows))}catch{notice('本地存储已满，请先导出记录')}
 render();
 for(const id of ['scenario','truth','source','next'])$(id).disabled=false;
 manualControls();
};
function download(name,data,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
$('json').onclick=()=>download('voice-experiment.json',JSON.stringify({clock:'browser performance.now ms; server clock separate',rows},null,2),'application/json');
$('csv').onclick=()=>download('voice-experiment.csv',Metrics.csv(rows),'text/csv;charset=utf-8');
$('clear').onclick=()=>{if(trial){notice('请先结束试验');return}if(confirm('清除本机试验记录？')){rows=[];localStorage.removeItem('course_trials');render()}};
window.addEventListener('pagehide',()=>{if(sid&&!(hosted&&transportMode==='mock'))navigator.sendBeacon((hosted?localApi:'')+'/api/end',JSON.stringify({session_id:sid}));release();stopAudio()});
controls(false);init();


