// Synthesised audio: engine hum tied to throttle, rain patter, scoop
// bubbles, green-field chime, thunder crack, touchdown thump. No assets.
export class GameAudio{
  constructor(){ this.ctx=null; this.muted=false; this.engine=null; }
  ensure(){
    if(this.ctx||this.muted) return;
    try{
      this.ctx=new (window.AudioContext||window.webkitAudioContext)();
      const osc=this.ctx.createOscillator(), gain=this.ctx.createGain(), filt=this.ctx.createBiquadFilter();
      osc.type='sawtooth'; osc.frequency.value=82; filt.type='lowpass'; filt.frequency.value=420;
      gain.gain.value=0.0; osc.connect(filt).connect(gain).connect(this.ctx.destination); osc.start();
      this.engine={osc,gain,filt};
    }catch{ this.ctx=null; }
  }
  update(throttle,speedKt,raining){
    if(!this.ctx||!this.engine) return;
    const t=this.ctx.currentTime;
    this.engine.osc.frequency.setTargetAtTime(64+throttle*86+speedKt*0.22,t,0.08);
    this.engine.gain.gain.setTargetAtTime(this.muted?0:0.028+throttle*0.05,t,0.1);
    this.engine.filt.frequency.setTargetAtTime(320+throttle*720+(raining?260:0),t,0.1);
  }
  blip(freq=880,dur=0.14,type='sine',vol=0.12){
    if(!this.ctx||this.muted) return;
    const o=this.ctx.createOscillator(), g=this.ctx.createGain(), t=this.ctx.currentTime;
    o.type=type; o.frequency.setValueAtTime(freq,t);
    o.frequency.exponentialRampToValueAtTime(freq*1.5,t+dur);
    g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
    o.connect(g).connect(this.ctx.destination); o.start(); o.stop(t+dur+0.02);
  }
  chime(){ this.blip(880,0.16); setTimeout(()=>this.blip(1318,0.22),90); }
  thunder(){
    if(!this.ctx||this.muted) return;
    const len=this.ctx.sampleRate*0.7, buf=this.ctx.createBuffer(1,len,this.ctx.sampleRate);
    const d=buf.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.2);
    const src=this.ctx.createBufferSource(), g=this.ctx.createGain(), f=this.ctx.createBiquadFilter();
    src.buffer=buf; f.type='lowpass'; f.frequency.value=300; g.gain.value=0.5;
    src.connect(f).connect(g).connect(this.ctx.destination); src.start();
  }
  thump(){ this.blip(72,0.28,'sine',0.32); }
  toggleMute(){ this.muted=!this.muted; if(this.engine) this.engine.gain.gain.value=0; return this.muted; }
}
