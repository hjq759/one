// Static Pages demonstration only. No model calls or speech recognition.
const PageMock=(()=>{
 const sessions=new Map();
 const id=()=>crypto.randomUUID();
 function emit(s,type,extra={}){s.events.push({seq:++s.seq,type,session_id:s.id,response_id:s.response,t_ms:performance.now(),...extra});if(s.events.length>2000)s.events.shift()}
 function cancel(s){const old=s.response;s.response=null;s.paused=false;s.ticket++;clearTimeout(s.timer);if(old)emit(s,'cancel',{response_id:old})}
 function onset(s){
  emit(s,'vad_onset');s.ticket++;
  if(!s.response)return;
  if(s.strategy==='direct'){cancel(s);return}
  s.paused=true;emit(s,'pause');const ticket=s.ticket;
  clearTimeout(s.timer);s.timer=setTimeout(()=>{if(s.paused&&s.ticket===ticket){s.paused=false;s.ticket++;emit(s,'decision_timeout',{fallback:'resume'});emit(s,'resume')}},s.timeout);
 }
 function text(s,value){
  if(s.response)onset(s);
  emit(s,'transcript',{text:value});
  // Fixed demonstration fixtures, never a real intent classifier.
  const feedback=['嗯，对','嗯，对。','嗯，对，你继续。'].includes(value);
  const stop=value.startsWith('停一下');
  const request=value.includes('解释')||value.includes('请讲')||stop;
  emit(s,'decision',{act:feedback?'feedback':stop?'stop':request?'request':'ignore',reason:feedback?'brief acknowledgement':'question or directive',compute_ms:null});
  if(s.paused){
   if(!request){clearTimeout(s.timer);s.paused=false;s.ticket++;emit(s,'resume');return}
   cancel(s);
  }
  if(feedback||!request)return;
  if(s.response)cancel(s);
  if(stop&&!value.includes('说'))return;
  s.response=id();emit(s,'response_start');
  const answer='这是模拟回答。声音的频率影响音高，振幅影响响度。我们可以继续讨论声音的特点。';
  emit(s,'text',{text:answer});emit(s,'generation_finished');
 }
 function call(path,data){
  if(path==='start'){
   const s={id:id(),strategy:data.strategy,timeout:data.timeout,seq:0,events:[],response:null,paused:false,ticket:0,run:0,quiet:0,talking:false};
   sessions.set(s.id,s);emit(s,'session_started',{mode:'mock',strategy:s.strategy});
   return {session_id:s.id,config:{mode:'mock',strategy:s.strategy,timeout_ms:s.timeout,vad:'RMS 500',onset_frames:3,frame_ms:20,silence_ms:500,decision:'静态演示'}};
  }
  const s=sessions.get(data.session_id);if(!s)throw Error('会话不存在');
  if(path==='events')return {events:s.events.filter(e=>e.seq>(data.after||0))};
  if(path==='text')text(s,String(data.text).trim());
  if(path==='audio'){
   const raw=atob(data.pcm),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),pcm=new Int16Array(bytes.buffer);
   for(let i=0;i+320<=pcm.length;i+=320){
    let sum=0;for(let j=i;j<i+320;j++)sum+=pcm[j]*pcm[j];const voiced=Math.sqrt(sum/320)>=500;
    if(!s.talking){s.run=voiced?s.run+1:0;if(s.run>=3){s.talking=true;s.quiet=0;onset(s)}}
    else {s.quiet=voiced?0:s.quiet+1;if(s.quiet>=25){s.talking=false;s.run=0;emit(s,'speech_unrecognized')}}
   }
  }
  if(path==='played'&&s.response===data.response_id&&!s.paused){const old=s.response;s.response=null;emit(s,'playback_finished',{response_id:old})}
  if(path==='control'){
   if(data.action==='cancel')cancel(s);
   if(data.action==='pause'&&s.response){s.paused=true;emit(s,'pause')}
   if(data.action==='resume'&&s.paused){clearTimeout(s.timer);s.paused=false;s.ticket++;emit(s,'resume')}
   if(data.action==='end'){cancel(s);sessions.delete(s.id)}
  }
  return {ok:true};
 }
 return {call};
})();
