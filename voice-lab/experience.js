// Navigation and guided experience. Existing API and experiment storage stay in app.js.
(()=>{
 const el=id=>document.getElementById(id);
 let readiness=null,checking=false,starting=false;
 const setDisabled=(node,value)=>{if(node.disabled!==value)node.disabled=value};
 function showView(name){
  if(!['home','learn','records','settings'].includes(name))name='home';
  document.querySelectorAll('[data-view-panel]').forEach(p=>p.hidden=p.dataset.viewPanel!==name);
  document.querySelectorAll('[data-view]').forEach(b=>{if(b.dataset.view===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
  if(name!=='learn'&&document.body.classList.contains('presentation-mode'))el('presentToggle').click();
  window.scrollTo({top:0,behavior:'instant'});
 }
 window.VoiceLabUI={showView};
 const viewFromHash=()=>({learnTitle:'learn',experiment:'home',top:'home'}[location.hash.slice(1)]||location.hash.slice(1)||'home');
 function navigate(name){if(location.hash==='#'+name)showView(name);else location.hash=name}
 document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.view)));
 window.addEventListener('hashchange',()=>showView(viewFromHash()));
 el('presentToggle').addEventListener('click',()=>showView(document.body.classList.contains('presentation-mode')?'learn':'home'));
 document.addEventListener('keydown',e=>{if(e.key==='Escape')showView('home')});
 function sync(){
  const real=el('mode').value==='real',active=typeof sid!=='undefined'&&!!sid;
  document.querySelectorAll('[data-strategy]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.strategy===el('strategy').value));setDisabled(b,active||starting)});
  document.querySelectorAll('[data-mode]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.mode===el('mode').value));setDisabled(b,active||starting)});
  document.querySelectorAll('[data-sample]').forEach(b=>setDisabled(b,!active||real));
  el('mic').hidden=!real;el('micStatus').hidden=!real;
  el('strategyHint').textContent=active?'当前策略已锁定。结束体验后，可以换另一种策略说同样的话。':'先体验A，再换成B说同样的话，比较处理结果。';
  el('start').textContent=starting?'正在启动…':active?'体验进行中':real?'开始语音对话':'开始模拟体验';
  el('end').textContent='结束体验';
  setDisabled(el('start'),active||starting||(real&&readiness!==true));
  if(!real)el('readyStatus').textContent='无需连接模型：开始后AI会朗读示例，再点下方一句插话。';
  else el('readyStatus').textContent=checking?'正在检查本地后端和服务配置…':readiness===true?'服务端口可连接。开始后会请求麦克风权限；模型推理效果仍需实际体验。':'真实语音尚未就绪。请到「连接设置」检查本地后端和模型服务；也可以先体验模拟。';
 }
 async function checkReal(){
  if(checking)return;checking=true;readiness=null;sync();
  let message='';
  try{
   const response=await fetch((hosted?localApi:'')+'/api/status',{signal:AbortSignal.timeout(5000)});
   if(!response.ok)throw Error('backend');
   const status=await response.json();
   if(!status.real_configured){readiness=false;message='本地后端已连接，但真实模型或VAD配置不完整。真实语音暂不可用。'}
   else{
    const probe=await api('probe');const services=Object.entries(probe.services||{});
    readiness=services.length>0&&services.every(([,v])=>['端口可连接','已加载','已配置'].includes(v));
    message=readiness?'配置已就绪，模型服务端口可连接；尚未验证实际推理。':'配置已填写，但部分模型服务无法连接。请检查服务是否启动。';
    el('probeResult').textContent=services.map(([k,v])=>k+' · '+v).join('，');
   }
  }catch{readiness=false;message='无法访问本地后端。请启动服务，并允许此网站访问本地网络。'}
  finally{checking=false;el('serviceReadiness').textContent=message;sync()}
 }
 el('checkReal').addEventListener('click',checkReal);
 el('mode').addEventListener('change',()=>{sync();if(el('mode').value==='real')checkReal()});
 el('strategy').addEventListener('change',sync);
 document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{if(sid)return;el('mode').value=b.dataset.mode;el('mode').dispatchEvent(new Event('change'))}));
 document.querySelectorAll('[data-strategy]').forEach(b=>b.addEventListener('click',()=>{if(sid)return;el('strategy').value=b.dataset.strategy;el('strategy').dispatchEvent(new Event('change'))}));
 document.querySelectorAll('[data-sample]').forEach(b=>b.addEventListener('click',()=>{el('script').selectedIndex=Number(b.dataset.sample);el('inject').click()}));
 const originalStart=el('start').onclick;
 el('start').onclick=async()=>{
  if(starting||sid)return;if(el('mode').value==='real'&&readiness!==true){navigate('settings');return}
  starting=true;sync();
  try{await originalStart();if(sid){if(config.mode==='mock')el('demo').click();else await el('mic').onclick()}}
  finally{starting=false;sync()}
 };
 const originalEnd=el('end').onclick;
 el('end').onclick=async()=>{await originalEnd();sync()};
 el('next').addEventListener('click',sync);
 new MutationObserver(sync).observe(el('strategy'),{attributes:true,attributeFilter:['disabled']});
 new MutationObserver(sync).observe(el('start'),{attributes:true,attributeFilter:['disabled']});
 window.addEventListener('voice-lab:event',sync);
 showView(new URLSearchParams(location.search).has('present')?'learn':viewFromHash());sync();
})();

