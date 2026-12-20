// Keyboard + mouse steering. Arrows / A,D roll; Up,Down pitch (Down = climb,
// flight-stick style, also W/S throttle); SPACE rain; SHIFT boost; F brake;
// C camera; G gear; A autopilot; P pause; M mute; mouse drag steers too.
import { clamp } from './config.js';

export class Input{
  constructor(canvas){
    this.keys=new Set(); this.mouse={down:false,x:0,y:0,roll:0,pitch:0};
    this.pressed=new Set();
    addEventListener('keydown',e=>{
      if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
      if(!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup',e=>this.keys.delete(e.code));
    canvas.addEventListener('pointerdown',e=>{this.mouse.down=true;this.mouse.x=e.clientX;this.mouse.y=e.clientY;});
    addEventListener('pointerup',()=>{this.mouse.down=false;this.mouse.roll=0;this.mouse.pitch=0;});
    addEventListener('pointermove',e=>{
      if(!this.mouse.down) return;
      this.mouse.roll=clamp((e.clientX-this.mouse.x)/130,-1,1);
      this.mouse.pitch=clamp((this.mouse.y-e.clientY)/130,-1,1);
    });
  }
  take(code){ const had=this.pressed.has(code); this.pressed.delete(code); return had; }
  read(){
    const k=c=>this.keys.has(c)?1:0;
    return {
      roll: clamp(k('ArrowRight')+k('KeyD')-k('ArrowLeft')-k('KeyA')+this.mouse.roll,-1,1),
      pitch: clamp(k('ArrowDown')-k('ArrowUp')+this.mouse.pitch,-1,1),
      throttleDelta: k('KeyW')-k('KeyS'),
      rain: this.keys.has('Space')||this.keys.has('KeyR'),
      boost: this.keys.has('ShiftLeft')||this.keys.has('ShiftRight'),
      brake: this.keys.has('KeyF'),
    };
  }
}
export const CONTROLS_LINE='←→ roll · ↓ climb ↑ dive · W/S throttle · SPACE rain · SHIFT boost · F brake · C camera · G gear';
