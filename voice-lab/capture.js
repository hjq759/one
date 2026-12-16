// Streaming area averaging preserves fractional phase across worklet blocks.
class Capture extends AudioWorkletProcessor {
 constructor(){super();this.remaining=sampleRate;this.sum=0;this.samples=[]}
 process(inputs){
  const input=inputs[0]?.[0];if(!input)return true;
  for(const x of input){
   let weight=16000;
   while(weight>0){
    const n=Math.min(weight,this.remaining);
    this.sum+=x*n;this.remaining-=n;weight-=n;
    if(this.remaining===0){
     const y=Math.round(this.sum/sampleRate*32767);
     this.samples.push(Math.max(-32768,Math.min(32767,y)));
     this.remaining=sampleRate;this.sum=0;
     if(this.samples.length===320){
      const frame=new Int16Array(this.samples);
      this.port.postMessage(frame.buffer,[frame.buffer]);this.samples=[];
     }
    }
   }
  }
  return true;
 }
}
registerProcessor('capture',Capture);
