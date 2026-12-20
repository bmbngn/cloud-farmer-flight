// Rendering: chase view over recognisable patchwork terrain, a BIG saturated
// aircraft in frame, scoopable clouds, rain you make, and the home runway
// ahead. Cockpit view swaps the chase plane for a lit instrument panel.
import { clamp, lerp } from './config.js';

export function makeProjector(p, W, H){
  const rad=p.heading*Math.PI/180, sin=Math.sin(rad), cos=Math.cos(rad);
  const camAltM=p.altFt*0.3048+16, focal=H*1.05;
  const horizon=H*0.40 + p.pitch*4.2 + p.bank*0.35;
  return function project(x,z,altFt=0){
    const dx=x-p.x, dz=z-p.z;
    const fwd=dx*sin+dz*cos, right=dx*cos-dz*sin;
    const f=Math.max(38,fwd);
    const s=focal/f;
    return { x:W/2+right*s, y:horizon+(camAltM-altFt*0.3048)*s, s, fwd, behind:fwd<38 };
  };
}
function poly(ctx,pts,fill,stroke){
  if(pts.some(q=>q.behind)) return;
  pts=pts.map(q=>({x:clamp(q.x,-420,1720),y:clamp(q.y,-420,1240)}));
  ctx.beginPath(); pts.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));
  ctx.closePath(); if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();}
}
function mixColor(a,b,t){
  const pa=[1,3,5].map(i=>parseInt(a.slice(i,i+2),16)), pb=[1,3,5].map(i=>parseInt(b.slice(i,i+2),16));
  return `rgb(${pa.map((v,i)=>Math.round(lerp(v,pb[i],t))).join(',')})`;
}

export function drawSky(ctx,W,H,map,t,storm){
  const g=ctx.createLinearGradient(0,0,0,H*0.62);
  g.addColorStop(0,storm?'#243b6b':map.sky[0]); g.addColorStop(1,storm?'#7fb2d9':map.sky[1]);
  ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
  // sun with halo
  const sx=W*0.82, sy=H*0.14;
  const halo=ctx.createRadialGradient(sx,sy,8,sx,sy,150);
  halo.addColorStop(0,'rgba(255,250,200,0.95)'); halo.addColorStop(1,'rgba(255,250,200,0)');
  ctx.fillStyle=halo; ctx.fillRect(sx-160,sy-160,320,320);
  ctx.fillStyle=map.sun; ctx.beginPath(); ctx.arc(sx,sy,34,0,7); ctx.fill();
  if(map.id==='aurora'){
    for(let i=0;i<3;i++){
      ctx.beginPath();
      for(let x=0;x<=W;x+=24){
        const y=H*0.10+i*34+Math.sin(x/210+t*0.4+i)*22;
        x?ctx.lineTo(x,y):ctx.moveTo(x,y);
      }
      ctx.strokeStyle=`rgba(${80+i*40},255,${170-i*30},0.5)`; ctx.lineWidth=20-i*4; ctx.stroke();
    }
  }
  // distant birds
  ctx.strokeStyle='rgba(20,40,60,0.65)'; ctx.lineWidth=2.4;
  for(let i=0;i<7;i++){
    const bx=(i*173+t*14)%(W+80)-40, by=H*0.13+((i*37)%70), f=Math.sin(t*7+i)*4;
    ctx.beginPath(); ctx.moveTo(bx-9,by+f); ctx.quadraticCurveTo(bx,by-5,bx+1,by+f);
    ctx.quadraticCurveTo(bx+5,by-5,bx+11,by+f); ctx.stroke();
  }
}

export function drawGround(ctx,W,H,world,map,project,p){
  const horizon=H*0.40+p.pitch*4.2;
  const g=ctx.createLinearGradient(0,horizon,0,H);
  g.addColorStop(0,mixColor(map.ground,'#ffffff',0.25)); g.addColorStop(1,map.ground);
  ctx.fillStyle=g; ctx.fillRect(0,horizon,W,H-horizon);
  // hills on the skyline (flat-topped, never hiding the strip)
  const hills=[...world.hills].map(h=>({...h,q:project(h.x,h.z,0)})).filter(h=>!h.q.behind&&h.q.fwd>900&&h.q.fwd<9000)
    .sort((a,b)=>b.q.fwd-a.q.fwd);
  for(const h of hills){
    const w=h.r*h.q.s, top=h.q.y-h.h*h.q.s*2.1;
    poly(ctx,[{x:h.q.x-w,y:h.q.y},{x:h.q.x-w*0.45,y:top},{x:h.q.x+w*0.45,y:top},{x:h.q.x+w,y:h.q.y}],
      mixColor(map.hill,map.sky[1],clamp(h.q.fwd/9000,0,0.65)));
    poly(ctx,[{x:h.q.x-w*0.45,y:top},{x:h.q.x+w*0.45,y:top},{x:h.q.x+w*0.3,y:top+14*h.q.s},{x:h.q.x-w*0.3,y:top+14*h.q.s}],
      'rgba(255,255,255,0.75)');
  }
  // river bend
  ctx.strokeStyle=map.water; ctx.lineCap='round';
  ctx.beginPath();
  for(let i=0;i<=22;i++){
    const z=-2600+i*300, x=-1900+Math.sin(i*0.75)*520;
    const q=project(x,z,0); if(q.behind) continue;
    ctx.lineWidth=clamp(150*q.s,2,90);
    i&&!project(x,z-300,0).behind?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y);
  }
  ctx.stroke();
  // patchwork fields: cracked orange when thirsty, lush green when rained on
  const fields=[...world.fields].map(f=>({...f,q:project(f.x,f.z,0)}))
    .filter(f=>!f.q.behind&&f.q.fwd>420&&f.q.fwd<7500).sort((a,b)=>b.q.fwd-a.q.fwd);
  for(const f of fields){
    const r=f.radiusM;
    const corners=[[-r,-r],[r,-r],[r,r],[-r,r]].map(([dx,dz])=>project(f.x+dx*0.92,f.z+dz*0.92,0));
    const wetT=clamp(f.wet/100,0,1);
    const base=f.thirsty?mixColor(map.dry,map.wet,wetT):mixColor('#d9b45c',map.wet,0.15+wetT*0.55);
    poly(ctx,corners,base,'rgba(70,45,15,0.35)');
    // crop rows
    ctx.strokeStyle='rgba(0,0,0,0.13)'; ctx.lineWidth=clamp(7*f.q.s,0.6,5);
    for(let i=-2;i<=2;i++){
      const a=project(f.x-r*0.85,f.z+i*r*0.36,0), b=project(f.x+r*0.85,f.z+i*r*0.36,0);
      if(!a.behind&&!b.behind){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
    }
    if(f.thirsty&&f.q.fwd<2600&&f.q.x>120&&f.q.x<1160&&f.q.y<610){
      const done=f.wet>=62;
      ctx.fillStyle=done?'#1f8f3e':'rgba(120,45,5,0.92)';
      const label=done?'✓ GREEN':`${f.crop.toUpperCase()} ${Math.round(f.wet)}%`;
      ctx.font=`800 ${clamp(30*f.q.s,10,24)}px system-ui`; ctx.textAlign='center';
      const tw=ctx.measureText(label).width+16;
      ctx.beginPath(); ctx.roundRect(f.q.x-tw/2,f.q.y-16,tw,30,15); ctx.fill();
      ctx.fillStyle='#fff'; ctx.fillText(label,f.q.x,f.q.y+5);
    }
  }
  drawRunway(ctx,world.runway,project);
  // houses and trees, far to near
  const sprites=[
    ...world.trees.map(t=>({kind:'tree',...t,q:project(t.x,t.z,0)})),
    ...world.houses.map(h=>({kind:'house',...h,q:project(h.x,h.z,0)})),
  ].filter(s=>!s.q.behind&&s.q.fwd>160&&s.q.fwd<4200).sort((a,b)=>b.q.fwd-a.q.fwd);
  for(const s of sprites){
    const u=s.s*s.q.s;
    if(s.kind==='tree'){
      ctx.fillStyle='#6b4423'; ctx.fillRect(s.q.x-2*u,s.q.y-16*u,4*u,16*u);
      ctx.fillStyle='#1e7d3a'; ctx.beginPath(); ctx.arc(s.q.x,s.q.y-30*u,20*u,0,7); ctx.fill();
      ctx.fillStyle='#35b06a'; ctx.beginPath(); ctx.arc(s.q.x-9*u,s.q.y-40*u,13*u,0,7); ctx.fill();
    }else{
      ctx.fillStyle=s.c; ctx.fillRect(s.q.x-20*u,s.q.y-22*u,40*u,22*u);
      poly(ctx,[{x:s.q.x-24*u,y:s.q.y-22*u},{x:s.q.x,y:s.q.y-40*u},{x:s.q.x+24*u,y:s.q.y-22*u}],'#c94f30');
      ctx.fillStyle='#5b3a1e'; ctx.fillRect(s.q.x-5*u,s.q.y-14*u,10*u,14*u);
    }
  }
}

export function drawRunway(ctx,rw,project){
  const rad=rw.heading*Math.PI/180, sx=Math.sin(rad), cz=Math.cos(rad);
  const corner=(along,across)=>project(rw.x+sx*along+cz*across, rw.z+cz*along-sx*across, 0);
  const L=rw.lengthM/2, Wd=rw.widthM/2;
  poly(ctx,[corner(-L,-Wd-16),corner(L,-Wd-16),corner(L,Wd+16),corner(-L,Wd+16)],'#8a8f7a');
  poly(ctx,[corner(-L,-Wd),corner(L,-Wd),corner(L,Wd),corner(-L,Wd)],'#333a45','#ffffff');
  // threshold piano keys + centreline dashes + touchdown zone
  ctx.fillStyle='#ffffff';
  for(let i=-3;i<=3;i++) poly(ctx,[corner(-L+18,i*8-3),corner(-L+95,i*8-3),corner(-L+95,i*8+3),corner(-L+18,i*8+3)],'#fff');
  for(let a=-L+150;a<L-80;a+=110) poly(ctx,[corner(a,-2.4),corner(a+58,-2.4),corner(a+58,2.4),corner(a,2.4)],'#ffe14d');
  for(const side of [-1,1]) for(let a=-L+130;a<-L+330;a+=64)
    poly(ctx,[corner(a,side*(Wd-9)),corner(a+34,side*(Wd-9)),corner(a+34,side*(Wd-4)),corner(a,side*(Wd-4))],'#fff');
  // PAPI lights beside the threshold
  const q=corner(-L+120,-Wd-42);
  if(!q.behind) for(let i=0;i<4;i++){
    ctx.fillStyle=i<2?'#ff3b30':'#ffffff';
    ctx.beginPath(); ctx.arc(q.x+i*clamp(26*q.s,5,17),q.y,clamp(11*q.s,3,8),0,7); ctx.fill();
    ctx.strokeStyle='#222'; ctx.lineWidth=1.5; ctx.stroke();
  }
  const label=corner(260,0);
  if(!label.behind&&label.fwd<2600){
    ctx.fillStyle='rgba(10,30,20,0.85)'; ctx.font=`900 ${clamp(44*label.s,12,30)}px system-ui`;
    ctx.textAlign='center'; ctx.fillText('HOME STRIP',label.x,label.y-18);
  }
}

export function drawClouds(ctx,world,project,t,p){
  const clouds=[...world.clouds].map(c=>({...c,q:project(c.x,c.z,c.altFt)}))
    .filter(c=>!c.q.behind&&c.q.fwd>1050&&c.q.fwd<8000).sort((a,b)=>b.q.fwd-a.q.fwd);
  for(const c of clouds){
    const u=c.q.s, w=Math.min(360,c.radiusM*u*1.35), h=w*0.34;
    const full=clamp(c.water/c.waterMax,0,1);
    // rain shaft under a full cloud: the water is visibly in there
    if(full>0.25&&!c.boss){
      const g=ctx.createLinearGradient(0,c.q.y,0,c.q.y+h*3.2);
      g.addColorStop(0,`rgba(70,160,255,${0.20*full})`); g.addColorStop(1,'rgba(70,160,255,0)');
      ctx.fillStyle=g; ctx.fillRect(c.q.x-w*0.34,c.q.y+h*0.3,w*0.68,h*3);
    }
    const puffs=[[-0.36,0.08,0.34],[-0.14,-0.16,0.44],[0.12,-0.22,0.5],[0.36,0.02,0.36],[0,0.14,0.46]];
    for(const [ox,oy,r] of puffs){
      ctx.fillStyle=c.boss?'#46536e':(full>0.15?'#ffffff':'rgba(255,255,255,0.55)');
      ctx.beginPath(); ctx.ellipse(c.q.x+ox*w,c.q.y+oy*h*2,w*r,h*r*1.5,0,0,7); ctx.fill();
    }
    ctx.fillStyle=c.boss?'#2e3a52':'rgba(160,205,240,0.55)';
    ctx.beginPath(); ctx.ellipse(c.q.x,c.q.y+h*0.42,w*0.46,h*0.34,0,0,7); ctx.fill();
    if(c.boss){
      // lightning core: the rich, dangerous heart you must scoop
      ctx.fillStyle='#ffe14d'; ctx.strokeStyle='#ff9500'; ctx.lineWidth=2;
      const bx=c.q.x, by=c.q.y+h*0.2, s=clamp(w*0.16,10,54);
      ctx.beginPath();
      ctx.moveTo(bx+s*0.25,by-s); ctx.lineTo(bx-s*0.45,by+s*0.25); ctx.lineTo(bx-s*0.02,by+s*0.25);
      ctx.lineTo(bx-s*0.3,by+s*1.25); ctx.lineTo(bx+s*0.5,by-s*0.05); ctx.lineTo(bx+s*0.05,by-s*0.05);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      if(c.q.fwd<4200){
        ctx.font=`900 ${clamp(34*u,12,26)}px system-ui`; ctx.textAlign='center';
        ctx.fillStyle='#2e1a47'; const label=`⚡ ${c.name}`;
        const tw=ctx.measureText(label).width+22;
        ctx.beginPath(); ctx.roundRect(c.q.x-tw/2,c.q.y-h*1.55,tw,34,17); ctx.fill();
        ctx.fillStyle='#ffe14d'; ctx.fillText(label,c.q.x,c.q.y-h*1.55+24);
      }
    }else if(c.q.fwd<3000&&full>0.05&&c.q.x>130&&c.q.x<1150&&c.q.y>110){
      ctx.font=`800 ${clamp(26*u,10,20)}px system-ui`; ctx.textAlign='center';
      ctx.fillStyle='rgba(10,70,120,0.9)';
      ctx.fillText(`☁ SCOOP ${Math.round(full*100)}%`,c.q.x,c.q.y-h*0.95);
    }
  }
}

// The hero: a big saturated cropduster seen from behind-above, belly tank
// showing its water, scoop mouth open in cloud, rain spraying from the wings.
export function drawPlane(ctx,W,H,p,t){
  const cx=W/2, cy=H*0.615, bank=p.bank*Math.PI/180;
  ctx.save(); ctx.translate(cx,cy); ctx.rotate(bank*0.72);
  const spec=p.spec, S=Math.min(W,H)/700;
  ctx.scale(S,S);
  // rain spray first, behind the wings
  if(p.raining&&p.water>0){
    for(let i=0;i<70;i++){
      const side=i%2?1:-1, fx=side*(40+((i*53)%250)), fy=26+((i*37)%40);
      const len=90+((i*29)%130)+Math.sin(t*22+i)*16;
      ctx.strokeStyle=`rgba(80,180,255,${0.5+((i*13)%40)/80})`; ctx.lineWidth=3.4;
      ctx.beginPath(); ctx.moveTo(fx,fy); ctx.lineTo(fx+side*len*0.22,fy+len); ctx.stroke();
      ctx.fillStyle='rgba(160,220,255,0.9)';
      ctx.beginPath(); ctx.arc(fx+side*len*0.22,fy+len,3.6,0,7); ctx.fill();
    }
  }
  // main wing with spray boom and nozzles
  const wing=ctx.createLinearGradient(-330,0,330,0);
  wing.addColorStop(0,spec.accent); wing.addColorStop(0.5,spec.color); wing.addColorStop(1,spec.accent);
  ctx.fillStyle=wing;
  ctx.beginPath();
  ctx.moveTo(-335,34); ctx.quadraticCurveTo(-180,-6,-52,-16); ctx.lineTo(52,-16);
  ctx.quadraticCurveTo(180,-6,335,34); ctx.quadraticCurveTo(180,52,52,40);
  ctx.lineTo(-52,40); ctx.quadraticCurveTo(-180,52,-335,34); ctx.fill();
  ctx.strokeStyle='rgba(0,0,0,0.28)'; ctx.lineWidth=3; ctx.stroke();
  ctx.fillStyle='#20303c'; ctx.fillRect(-322,44,644,7);
  for(let x=-300;x<=300;x+=50){ ctx.fillStyle=p.raining?'#54c8ff':'#8fa8b5';
    ctx.beginPath(); ctx.arc(x,58,6,0,7); ctx.fill(); }
  // tailplane + fin
  ctx.fillStyle=spec.accent;
  ctx.beginPath(); ctx.moveTo(-128,118); ctx.lineTo(128,118); ctx.lineTo(96,142); ctx.lineTo(-96,142); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0,52); ctx.lineTo(16,128); ctx.lineTo(-30,128); ctx.quadraticCurveTo(-8,84,0,52); ctx.fill();
  ctx.fillStyle='#fff'; ctx.font='900 30px system-ui'; ctx.textAlign='center'; ctx.fillText('☁',-4,116);
  // fuselage
  const body=ctx.createLinearGradient(-58,0,58,0);
  body.addColorStop(0,spec.accent); body.addColorStop(0.42,spec.color);
  body.addColorStop(0.72,'#ffffff'); body.addColorStop(1,spec.color);
  ctx.fillStyle=body;
  ctx.beginPath();
  ctx.moveTo(0,-134); ctx.quadraticCurveTo(54,-96,58,-24); ctx.quadraticCurveTo(56,58,26,112);
  ctx.lineTo(-26,112); ctx.quadraticCurveTo(-56,58,-58,-24); ctx.quadraticCurveTo(-54,-96,0,-134); ctx.fill();
  ctx.strokeStyle='rgba(0,0,0,0.3)'; ctx.lineWidth=3; ctx.stroke();
  // canopy with pilot
  ctx.fillStyle='#173a52'; ctx.beginPath(); ctx.ellipse(0,-66,34,52,0,0,7); ctx.fill();
  ctx.fillStyle='#7fd4ff'; ctx.beginPath(); ctx.ellipse(-9,-84,17,30,-0.25,0,7); ctx.fill();
  ctx.fillStyle='#f2b183'; ctx.beginPath(); ctx.arc(2,-58,15,0,7); ctx.fill();
  ctx.fillStyle='#e33f2e'; ctx.beginPath(); ctx.arc(2,-66,16,Math.PI,0); ctx.fill();
  ctx.fillRect(-14,-68,32,7);
  // belly water tank with live level
  ctx.fillStyle='rgba(225,245,255,0.92)';
  ctx.beginPath(); ctx.roundRect(-38,6,76,86,20); ctx.fill();
  ctx.strokeStyle='#17648f'; ctx.lineWidth=4; ctx.stroke();
  const lvl=clamp(p.water/p.waterMax,0,1);
  if(lvl>0){ ctx.fillStyle='#1b9bd8'; ctx.save();
    ctx.beginPath(); ctx.roundRect(-34,10,68,78,16); ctx.clip();
    ctx.fillRect(-34,88-lvl*78,68,lvl*78); ctx.restore(); }
  ctx.fillStyle='#0b4a6e'; ctx.font='900 21px system-ui';
  ctx.fillText(`${Math.round(p.water)}`,0,58);
  ctx.font='800 13px system-ui'; ctx.fillText('WATER',0,76);
  // scoop mouth on the nose, open while drinking cloud
  ctx.fillStyle=p.scooping?'#54c8ff':'#20303c';
  ctx.beginPath(); ctx.ellipse(0,-120,p.scooping?34:24,p.scooping?20:12,0,0,7); ctx.fill();
  ctx.strokeStyle='#fff'; ctx.lineWidth=3; ctx.stroke();
  if(p.scooping){
    ctx.strokeStyle='rgba(255,255,255,0.9)'; ctx.lineWidth=5;
    for(let i=-2;i<=2;i++){ ctx.beginPath(); ctx.moveTo(i*44,-205); ctx.quadraticCurveTo(i*18,-164,i*9,-128); ctx.stroke(); }
  }
  // propeller blur + spinner (nose is away from us, disc reads at the top)
  ctx.fillStyle='rgba(240,248,255,0.35)';
  ctx.beginPath(); ctx.ellipse(0,-140,92,14,0,0,7); ctx.fill();
  ctx.strokeStyle='rgba(30,45,60,0.55)'; ctx.lineWidth=5;
  const pa=t*38;
  ctx.beginPath(); ctx.moveTo(Math.cos(pa)*88,-140+Math.sin(pa)*12);
  ctx.lineTo(-Math.cos(pa)*88,-140-Math.sin(pa)*12); ctx.stroke();
  // landing gear
  if(p.gear){ ctx.strokeStyle='#20303c'; ctx.lineWidth=8;
    for(const side of [-1,1]){ ctx.beginPath(); ctx.moveTo(side*34,66); ctx.lineTo(side*66,118); ctx.stroke();
      ctx.fillStyle='#16222c'; ctx.beginPath(); ctx.arc(side*70,128,17,0,7); ctx.fill();
      ctx.fillStyle='#dfe9ef'; ctx.beginPath(); ctx.arc(side*70,128,7,0,7); ctx.fill(); } }
  // nav lights
  ctx.fillStyle='#ff3b30'; ctx.beginPath(); ctx.arc(-332,36,8,0,7); ctx.fill();
  ctx.fillStyle='#2ee66b'; ctx.beginPath(); ctx.arc(332,36,8,0,7); ctx.fill();
  ctx.restore();
}

export function drawCockpit(ctx,W,H,p,t){
  // instrument coaming with six lit gauges over the same terrain
  ctx.fillStyle='#1c2733';
  ctx.beginPath(); ctx.moveTo(0,H); ctx.lineTo(0,H*0.74);
  ctx.quadraticCurveTo(W/2,H*0.60,W,H*0.74); ctx.lineTo(W,H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle='#54c8ff'; ctx.lineWidth=3; ctx.stroke();
  const gauges=[
    ['SPEED',`${Math.round(p.speedKt)}kt`,p.speedKt/170,'#54c8ff'],
    ['ALT',`${Math.round(p.altFt)}ft`,p.altFt/4200,'#2ee6a8'],
    ['WATER',`${Math.round(p.water)}`,p.water/p.waterMax,'#1b9bd8'],
    ['FUEL',`${Math.round(p.fuel)}`,p.fuel/p.fuelMax,'#ffb300'],
    ['HULL',`${Math.round(p.hull)}`,p.hull/p.hullMax,'#ff7a1a'],
    ['V/S',`${Math.round(p.vsFpm)}`,clamp((p.vsFpm+1800)/3600,0,1),'#ff4f9a'],
  ];
  gauges.forEach(([label,val,frac,color],i)=>{
    const gx=W*(0.245+i*0.102), gy=H*0.85, r=Math.min(W,H)*0.055;
    ctx.fillStyle='#0d1620'; ctx.beginPath(); ctx.arc(gx,gy,r,0,7); ctx.fill();
    ctx.strokeStyle=color; ctx.lineWidth=4; ctx.stroke();
    const a=Math.PI*0.75+clamp(frac,0,1)*Math.PI*1.5;
    ctx.strokeStyle='#fff'; ctx.lineWidth=4; ctx.beginPath();
    ctx.moveTo(gx,gy); ctx.lineTo(gx+Math.cos(a)*r*0.78,gy+Math.sin(a)*r*0.78); ctx.stroke();
    ctx.fillStyle='#fff'; ctx.font=`800 ${r*0.34}px system-ui`; ctx.textAlign='center';
    ctx.fillText(val,gx,gy+r*0.52);
    ctx.fillStyle=color; ctx.font=`900 ${r*0.3}px system-ui`; ctx.fillText(label,gx,gy-r*0.42);
  });
  // artificial horizon
  const hx=W/2, hy=H*0.705, hr=Math.min(W,H)*0.055;
  ctx.save(); ctx.beginPath(); ctx.arc(hx,hy,hr,0,7); ctx.clip();
  ctx.translate(hx,hy); ctx.rotate(-p.bank*Math.PI/180);
  ctx.fillStyle='#2a9bd8'; ctx.fillRect(-hr,-hr-p.pitch*2,hr*2,hr);
  ctx.fillStyle='#8a5a2b'; ctx.fillRect(-hr,-p.pitch*2,hr*2,hr*2);
  ctx.restore();
  ctx.strokeStyle='#ffe14d'; ctx.lineWidth=4; ctx.beginPath();
  ctx.moveTo(hx-hr*0.7,hy); ctx.lineTo(hx-hr*0.2,hy); ctx.lineTo(hx,hy+7);
  ctx.lineTo(hx+hr*0.2,hy); ctx.lineTo(hx+hr*0.7,hy); ctx.stroke();
  ctx.strokeStyle='#fff'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(hx,hy,hr,0,7); ctx.stroke();
  // canopy frame
  ctx.strokeStyle='rgba(20,32,44,0.9)'; ctx.lineWidth=16;
  ctx.beginPath(); ctx.moveTo(0,H*0.78); ctx.quadraticCurveTo(W*0.06,H*0.2,W*0.30,0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W,H*0.78); ctx.quadraticCurveTo(W*0.94,H*0.2,W*0.70,0); ctx.stroke();
}

export function drawWeather(ctx,W,H,state,t){
  if(state.hail){
    ctx.strokeStyle='rgba(255,255,255,0.85)'; ctx.lineWidth=3;
    for(let i=0;i<90;i++){
      const x=((i*137+t*520)%W), y=((i*89+t*760)%H);
      ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x-16,y+34); ctx.stroke();
    }
  }
  if(state.boltFlash>0){
    ctx.fillStyle=`rgba(255,240,160,${state.boltFlash*0.55})`; ctx.fillRect(0,0,W,H);
    ctx.strokeStyle='#fff59d'; ctx.lineWidth=7; ctx.beginPath();
    let x=W*0.63,y=0; ctx.moveTo(x,y);
    for(let i=0;i<7;i++){ x+=(i%2?-46:38); y+=H*0.075; ctx.lineTo(x,y); }
    ctx.stroke();
  }
  if(state.stalled){
    ctx.fillStyle='rgba(200,30,20,0.9)';
    ctx.beginPath(); ctx.roundRect(W/2-150,H*0.20,300,46,12); ctx.fill();
    ctx.fillStyle='#fff'; ctx.font='900 30px system-ui'; ctx.textAlign='center';
    ctx.fillText('⚠ STALL — NOSE DOWN',W/2,H*0.20+33);
  }
}
