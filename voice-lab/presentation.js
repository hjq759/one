// Presentation layer only: observes existing events, never makes interruption decisions.
(()=>{
 const el=id=>document.getElementById(id);
 const toggle=el('presentToggle');
 function presentation(on){document.body.classList.toggle('presentation-mode',on);toggle.setAttribute('aria-pressed',String(on));toggle.textContent=on?'退出课堂展示':'课堂展示'}
 toggle.addEventListener('click',()=>{presentation(!document.body.classList.contains('presentation-mode'));if(document.body.classList.contains('presentation-mode'))window.scrollTo({top:0,behavior:'smooth'})});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')presentation(false)});
 document.querySelectorAll('a[href="#experiment"]').forEach(a=>a.addEventListener('click',()=>presentation(false)));
 function guide(){const real=el('mode').value==='real';el('modeGuide').textContent=real?'真实语音：先启动已配置后端，再开始会话并启用麦克风。页面不会自动把真实服务失败改成模拟结果。':'模拟演示：使用预设文字和浏览器朗读，不调用真实识别模型；麦克风只可检测起声，无法理解真人讲话。';document.querySelector('.mock-only').hidden=real;}
 el('mode').addEventListener('change',guide);guide();
 const stages=[...document.querySelectorAll('[data-event-step]')];
 let current=-1, direct=false;
 function progress(index){current=index;stages.forEach((s,i)=>{s.classList.toggle('active',i===index);s.classList.toggle('done',i<index);s.classList.toggle('skipped',direct&&(i===1||i===2)&&index===3);if(i===index)s.setAttribute('aria-current','step');else s.removeAttribute('aria-current')})}
 function message(title,body,kind=''){const root=el('liveDecision');root.dataset.kind=kind;root.querySelector('strong').textContent=title;root.querySelector('p').textContent=body}
 const acts={feedback:'附和',ignore:'无需回应',request:'新请求',replace:'替换请求',correct:'纠正',stop:'停止',resume:'继续原任务',followup:'接续回答',clarify_unit:'需要澄清'};
 window.addEventListener('voice-lab:event',({detail:e})=>{
  if(e.type==='session_started'){direct=el('strategy').value==='direct';progress(-1);message('会话已开始',direct?'当前为A策略：达到起声条件后直接取消旧回答。':'当前为B策略：先暂停，再依据判断恢复或取消。')}
  if(e.type==='vad_onset'){direct=el('strategy').value==='direct';progress(0);message('检测到用户开口','这里只确认有声音，尚不能说明用户想结束原回答。')}
  if(e.type==='pause'){progress(1);message('先暂停，保留原回答','给用户让出说话空间，同时等待识别文字与插话判断。')}
  if(e.type==='pause_ack'&&current===1)message('浏览器已执行暂停','这是软件暂停回执；扬声器真实停止时间需要外部录音测量。');
  if(e.type==='transcript'&&current>=0&&!(direct&&current===3)){progress(direct?0:2);message('收到用户文字','“'+e.text+'” — '+(direct?'A已走取消路径，文字用于后续输入处理。':'接下来判断是否应结束原回答。'))}
  if(e.type==='decision_wait'){progress(2);message('证据还不够，继续等待','仍在等待判断；超过配置时限将按回退规则处理。')}
  if(e.type==='decision'&&!(direct&&current===3)){if(!direct)progress(2);message('判断结果：'+(acts[e.act]||e.act||'尚未提供'),'依据与耗时可在下方时间线和诊断信息中核对。判断结果不是人工标准答案。')}
  if(e.type==='resume'){progress(3);message('恢复原回答','保留的播放位置可以继续使用，不必重新生成整段回答。','resume')}
  if(e.type==='cancel'){progress(3);message(direct?'A策略：直接取消旧回答':'B策略：确认后取消旧回答',direct?'达到起声条件即结束旧任务；是否处理正确，还需核验后续结果。':'结束旧任务并清理待播音频；后续由输入内容决定是否生成新回复。','cancel')}
  if(e.type==='decision_timeout'){progress(3);message('判断超时，按配置恢复','这是等待失败后的回退，不等于已经确认用户是在附和。')}
  if(e.type==='error')message('出现服务错误','请检查下方错误提示；失败应如实记录到实验中。','cancel');
 });
 const activeTrial=()=>typeof trial!=='undefined'&&trial;
 function trialStatus(){const active=activeTrial();el('trialIndicator').textContent=active?'试验进行中 · 请完成核验后保存':'未开始试验';el('trial').disabled=!!active;el('finish').disabled=!active;}
 el('trial').addEventListener('click',trialStatus);el('finish').addEventListener('click',trialStatus);trialStatus();
 const originalChat=el('chat');new MutationObserver(()=>{const empty=originalChat.querySelector('.chat-empty');if(empty&&originalChat.querySelector(':scope > p'))empty.remove();originalChat.scrollTop=originalChat.scrollHeight}).observe(originalChat,{childList:true,subtree:true,characterData:true});
 if(new URLSearchParams(location.search).has('present'))presentation(true);
})();

