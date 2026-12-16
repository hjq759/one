(function(root){
function summary(rows){
 const median=values=>{const a=values.filter(Number.isFinite).sort((x,y)=>x-y);return {n:a.length,ms:a.length?(a[(a.length-1)>>1]+a[a.length>>1])/2:null}};
 const valid=rows.filter(r=>['success','failure'].includes(r.outcome));
 const no=valid.filter(r=>r.truth==='continue'),yes=valid.filter(r=>r.truth==='interrupt');
 const rate=(num,den)=>({numerator:num,denominator:den,rate:den?num/den:null});
 return {total:rows.length,false_cancel:rate(no.filter(r=>r.cancelled).length,no.length),
  interruption_success:rate(yes.filter(r=>r.outcome==='success'&&r.cancelled&&r.correct).length,yes.length),
  failures:rows.filter(r=>r.outcome==='failure').length,unknown:rows.filter(r=>!['success','failure'].includes(r.outcome)).length,
  pauses:rows.reduce((n,r)=>n+(r.pause_count||0),0),ack_pauses:no.reduce((n,r)=>n+(r.pause_count||0),0),
  pause_ms:median(rows.map(r=>r.pause_ms)),decision_ms:median(rows.map(r=>r.decision_ms)),
  software_stop_ms:median(rows.map(r=>r.software_stop_ms)),timeouts:rows.reduce((n,r)=>n+(r.timeouts||0),0),
  errors:rows.reduce((n,r)=>n+(r.errors||0),0),stale:rows.reduce((n,r)=>n+(r.stale||0),0)};
}
const csv=rows=>{const keys=['trial_id','session_id','strategy','mode','source','scenario','truth','outcome','correct','cancelled','pause_count','pause_ms','decision_ms','software_stop_ms','acoustic_stop_ms','timeouts','errors','stale','note','config','events'];const quote=x=>{let s=typeof x==='object'&&x!==null?JSON.stringify(x):String(x??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};return [keys.join(','),...rows.map(r=>keys.map(k=>quote(k==='config'?{mode:r.mode,strategy:r.strategy,timeout_ms:r.timeout_ms,vad:r.vad,onset_frames:r.onset_frames,frame_ms:r.frame_ms,silence_ms:r.silence_ms}:r[k])).join(','))].join('\n')};
if(typeof module!=='undefined')module.exports={summary,csv};else root.Metrics={summary,csv};
})(globalThis);
