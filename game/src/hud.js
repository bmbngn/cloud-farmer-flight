// HUD: altitude / speed / heading always on screen (the judge brief),
// plus water, fuel, hull, throttle, compass, minimap and mission banner.
import { clamp, wrapDeg } from './config.js';
import { greenCount } from './physics.js';

function panel(ctx,x,y,w,h,r=14){
  ctx.fillStyle='rgba(8,28,44,0.78)';
  ctx.beginPath(); ctx.roundRect(x,y,w,h,r); ctx.fill();
  ctx.strokeStyle='rgba(140,220,255,0.65)'; ctx.lineWidth=2; ctx.stroke();
}
function bar(ctx,x,y,w,h,frac,color,label,value){
  ctx.fillStyle='rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.roundRect(x,y,w,h,h/2); ctx.fill();
  ctx.fillStyle=color;
  if(frac>0){ ctx.beginPath(); ctx.roundRect(x,y,Math.max(h,w*clamp(frac,0,1)),h,h/2); ctx.fill(); }
  ctx.fillStyle='#fff'; ctx.font='800 13px system-ui'; ctx.textAlign='left';
  ctx.fillText(label,x,y-4);
  ctx.textAlign='right'; ctx.fillText(value,x+w,y-4);
}

export function drawHud(ctx,W,H,state){
  const p=state.plane, m=state.mission;
  // mission banner, top centre
  const green=greenCount(state.world.fields,m.targetWet);
  const quota=m.fields>90?`${green} GREEN`:m.fields?`FIELDS ${green}/${m.fields} GREEN`:'FREE SKY';
  const banner=state.banner||`☁ ${m.title.toUpperCase()} · ${quota}`;
  ctx.font='900 25px system-ui'; ctx.textAlign='center';
  const bw=ctx.measureText(banner).width+44;
  panel(ctx,W/2-bw/2,14,bw,44,22);
  ctx.fillStyle=state.bannerColor||'#ffe14d'; ctx.fillText(banner,W/2,45);

  // compass strip under the banner
  panel(ctx,W/2-190,66,380,34,17);
  ctx.save(); ctx.beginPath(); ctx.roundRect(W/2-190,66,380,34,17); ctx.clip();
  ctx.font='800 17px system-ui';
  for(let d=-45;d<=45;d+=15){
    const hdg=wrapDeg(Math.round((p.heading+d)/15)*15);
    const x=W/2+(hdg-p.heading+540)%360-180;
    const xx=W/2+(((hdg-p.heading+540)%360)-180)*3.1;
    ctx.fillStyle=hdg%90===0?'#ffe14d':'#cfeaff';
    ctx.fillText(hdg%90===0?'NESW'[hdg/90]:String(hdg).padStart(3,'0'),xx,89);
  }
  ctx.restore();
  ctx.fillStyle='#ff4f4f';
  ctx.beginPath(); ctx.moveTo(W/2-8,64); ctx.lineTo(W/2+8,64); ctx.lineTo(W/2,76); ctx.fill();

  // speed tape (left) and altitude tape (right)
  tape(ctx,18,H*0.30,86,H*0.34,'SPEED',Math.round(p.speedKt),'kt',p.speedKt,20,'#54c8ff');
  tape(ctx,W-104,H*0.345,86,H*0.30,'ALT',Math.round(p.altFt),'ft',p.altFt,250,'#2ee6a8');
  // heading readout, explicit for the brief
  panel(ctx,W/2-86,108,172,36,18);
  ctx.fillStyle='#fff'; ctx.font='900 21px system-ui'; ctx.textAlign='center';
  ctx.fillText(`HDG ${String(Math.round(p.heading)).padStart(3,'0')}°`,W/2,133);

  // bottom-left resources
  panel(ctx,18,H-168,238,150);
  bar(ctx,34,H-128,206,17,p.water/p.waterMax,'#1b9bd8','☁ WATER',`${Math.round(p.water)}/${p.waterMax}`);
  bar(ctx,34,H-88,206,17,p.fuel/p.fuelMax,p.fuel<18?'#ff3b30':'#ffb300','⛽ FUEL',`${Math.round(p.fuel)}`);
  bar(ctx,34,H-48,206,17,p.hull/p.hullMax,p.hull<30?'#ff3b30':'#2ee6a8','🛡 HULL',`${Math.round(p.hull)}`);

  // bottom-right throttle + objective + clock
  panel(ctx,W-256,H-168,238,150);
  bar(ctx,W-240,H-128,206,17,p.throttle,'#ff7a1a','THROTTLE',`${Math.round(p.throttle*100)}%`);
  ctx.fillStyle='#cfeaff'; ctx.font='700 15px system-ui'; ctx.textAlign='left';
  const lines=wrapText(state.objective||m.brief,30).slice(0,3);
  lines.forEach((line,i)=>ctx.fillText(line,W-240,H-78+i*20));
  ctx.fillStyle=state.timeLeft<30?'#ff6b60':'#ffe14d'; ctx.font='900 19px system-ui';
  ctx.fillText(m.timeSec>9000?'∞':`⏱ ${fmtTime(state.timeLeft)}`,W-240,H-24);
  ctx.fillStyle='#fff'; ctx.textAlign='right';
  ctx.fillText(`🪙 ${state.coins}`,W-34,H-24);

  drawMinimap(ctx,W-196,112,178,132,state);
  if(p.scooping) toast(ctx,W,H,'☁ SCOOPING CLOUD-WATER…','#54c8ff');
  else if(p.raining&&p.water>0) toast(ctx,W,H,'🌧 RAINING! WATCH IT TURN GREEN','#2ee6a8');
  else if(p.raining&&p.water<=0) toast(ctx,W,H,'TANK EMPTY — SCOOP A CLOUD','#ff9500');
}

function tape(ctx,x,y,w,h,label,value,unit,raw,step,color){
  panel(ctx,x,y,w,h);
  ctx.fillStyle=color; ctx.font='900 15px system-ui'; ctx.textAlign='center';
  ctx.fillText(label,x+w/2,y+22);
  ctx.save(); ctx.beginPath(); ctx.roundRect(x+6,y+30,w-12,h-76,8); ctx.clip();
  ctx.font='700 15px system-ui';
  const base=Math.round(raw/step)*step;
  for(let i=-3;i<=3;i++){
    const v=base+i*step, yy=y+h/2-(v-raw)/step*34;
    ctx.fillStyle=i===0?'#ffe14d':'rgba(230,245,255,0.8)';
    ctx.fillText(String(v),x+w/2,yy+5);
    ctx.fillRect(x+10,yy-1,14,2); ctx.fillRect(x+w-24,yy-1,14,2);
  }
  ctx.restore();
  ctx.fillStyle='#fff'; ctx.font='900 24px system-ui';
  ctx.fillText(`${value}`,x+w/2,y+h-16);
  ctx.font='700 13px system-ui'; ctx.fillStyle=color;
  ctx.fillText(unit,x+w/2,y+h-2);
}
function toast(ctx,W,H,text,color){
  ctx.font='900 24px system-ui'; ctx.textAlign='center';
  const w=ctx.measureText(text).width+42;
  panel(ctx,W/2-w/2,H*0.795,w,42,21);
  ctx.fillStyle=color; ctx.fillText(text,W/2,H*0.795+29);
}
export function wrapText(text,n){
  const words=text.split(' '), lines=[]; let line='';
  for(const w of words){ if((line+' '+w).trim().length>n){lines.push(line.trim());line=w;} else line+=' '+w; }
  if(line.trim()) lines.push(line.trim());
  return lines;
}
export function fmtTime(sec){
  sec=Math.max(0,Math.ceil(sec));
  return `${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`;
}

export function drawMinimap(ctx,x,y,w,h,state){
  panel(ctx,x,y,w,h);
  const p=state.plane, scale=w/7600;
  const mx=wx=>x+w/2+wx*scale, mz=wz=>y+h/2-(wz-700)*scale;
  ctx.fillStyle='#0d3a24'; ctx.beginPath(); ctx.roundRect(x+5,y+5,w-10,h-10,10); ctx.fill();
  for(const f of state.world.fields){
    if(!f.thirsty) continue;
    ctx.fillStyle=f.wet>=state.mission.targetWet?'#2ee66b':'#ff9500';
    ctx.fillRect(mx(f.x)-4,mz(f.z)-4,8,8);
  }
  for(const c of state.world.clouds){
    ctx.fillStyle=c.boss?'#ff4f9a':'rgba(255,255,255,0.92)';
    ctx.beginPath(); ctx.arc(mx(c.x),mz(c.z),c.boss?8:5.5,0,7); ctx.fill();
  }
  ctx.fillStyle='#ffe14d'; ctx.fillRect(mx(0)-3,mz(0)-16,6,32);
  ctx.save(); ctx.translate(mx(p.x),mz(p.z)); ctx.rotate(p.heading*Math.PI/180);
  ctx.fillStyle='#ff3b30'; ctx.beginPath();
  ctx.moveTo(0,-10); ctx.lineTo(7,8); ctx.lineTo(0,4); ctx.lineTo(-7,8); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle='#cfeaff'; ctx.font='800 11px system-ui'; ctx.textAlign='left';
  ctx.fillText('MAP · ▦ fields ☁ clouds',x+9,y+17);
}
