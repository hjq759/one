// Scripted teaching visualization. It does not produce experiment results.
(()=>{
 const $=id=>document.getElementById(id);
 const stages=['AI 讲话','听到插话','处理插话','后续结果'];
 const speaking=['正在讲述','AI 正在说话，用户正在听。','talk'];
 const scenarios={
  ack:{
   utter:'用户说“嗯，对，你继续”。这可能只是表示听懂了。',
   a:[['已取消','起声达到条件，旧回答被取消。','cancel'],['原话中断','附和没有新问题，原来的讲述可能就此断掉。','cancel']],
   b:[['正在判断','先停在当前位置，再根据识别文字判断是否需要让话。','pause'],['接着讲','判断为附和时，从刚才的位置继续播放。','talk']],
   why:'暂停保留了原回答。如果把附和识别正确，就有机会减少不必要的取消；代价是听众会听到一次短暂停顿。'
  },
  request:{
   utter:'用户说“先别讲这个，解释一下共振峰”。这表达了换问题的意图。',
   a:[['已取消','检测到起声就取消旧回答。','cancel'],['处理新问题','识别新问题后，开始生成新的回答。','talk']],
   b:[['正在判断','先暂停，识别文字后判断是否需要换问题。','pause'],['处理新问题','若判断为新请求，取消旧回答，开始新回答。','talk']],
   why:'两种方式都能尝试处理新请求。先判断可能增加等待，也可能判断错。要测量新请求是否被正确接受和等待多久。'
  },
  stop:{
   utter:'用户说“停一下”。这里假设用户明确要求停止。',
   a:[['已取消','起声达到条件，旧回答立即进入取消流程。','cancel'],['停止回答','旧回答停止，不继续播放。','cancel']],
   b:[['正在判断','先暂停，等待识别文字和意图判断。','pause'],['停止回答','判断为明确停止后，取消旧回答。','cancel']],
   why:'先暂停能让播放先让出空间，随后确认是否真的停止。直接取消少了一次判断等待，适合明确停止的情形。'
  },
  misread:{
   utter:'用户提出新问题。这里假设识别系统把它误听成“嗯”。',
   a:[['已取消','起声触发取消旧回答。','cancel'],['请求可能丢失','错误文字没有表达新请求，后续处理可能失败。','cancel']],
   b:[['正在判断','先暂停，并根据错误的识别文字判断。','pause'],['错误恢复','把新问题当作附和，旧回答继续，用户可能要重复。','talk']],
   why:'两阶段策略也依赖识别质量。误把请求当附和会漏掉真正的打断，所以还必须测真正打断的成功率。'
  }
 };
 let step=0,timer=null;
 function card(letter,item){
  $('learn'+letter+'State').textContent=item[0];
  $('learn'+letter+'Desc').textContent=item[1];
  document.querySelector(letter==='A'?'.direct-card':'.two-card').dataset.phase=item[2];
 }
 function render(){
  const s=scenarios[$('learnScenario').value];
  const base=step===0?speaking:['检测到起声',s.utter,'listen'];
  card('A',step<2?base:s.a[step-2]);
  card('B',step<2?base:s.b[step-2]);
  $('learnSteps').replaceChildren();
  stages.forEach((name,i)=>{
   const el=document.createElement('span');el.textContent=(i+1)+' · '+name;
   el.className=i===step?'current':i<step?'done':'';
   if(i===step)el.setAttribute('aria-current','step');
   $('learnSteps').append(el);
  });
  $('learnWhyTitle').textContent=step===3?'这一幕说明什么？':'观察重点';
  $('learnWhy').textContent=step===3?s.why:step===2?'A 已进入取消流程。B 先保留播放位置，再等待判断。':step===1?'两种方案收到相同的起声信号。声音本身还不能告诉我们用户想做什么。':'两种方案都在播放同一段回答，麦克风仍可接收声音。';
  $('learnNext').disabled=step===3;
 }
 function stop(){if(timer!==null)clearInterval(timer);timer=null;$('learnPlay').textContent=step===3?'重新播放':'播放过程'}
 function advance(){if(step<3)step++;render();if(step===3)stop()}
 $('learnPlay').onclick=()=>{
  if(timer!==null){stop();return}
  if(step===3){step=0;render()}
  $('learnPlay').textContent='暂停演示';timer=setInterval(advance,1400);
 };
 $('learnNext').onclick=()=>{stop();advance()};
 $('learnReset').onclick=()=>{stop();step=0;render();stop()};
 $('learnScenario').onchange=()=>{stop();step=0;render();stop()};
 render();
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
  $('learnPlay').click();
 }
})();
