// CLOUD FARMER — make rain where fields thirst.
// Scoop storm clouds, rain on cracked fields until they turn green,
// dodge the boss thunderhead's bolts, then land on the home strip.
import { MAPS, PLANES, MODES, UPGRADES, purchaseUpgrade, mapById, planeById, clamp } from './config.js';
import { MISSIONS, missionForMode } from './missions.js';
import { newPlane, stepFlight, scoopCloud, makeRain, greenCount, gradeLanding, onRunway, autopilotInput, distanceM } from './physics.js';
import { makeWorld, stepWorld } from './world.js';
import { makeProjector, drawSky, drawGround, drawClouds, drawPlane, drawCockpit, drawWeather } from './render.js';
import { drawHud, wrapText } from './hud.js';
import { Input, CONTROLS_LINE } from './input.js';
import { GameAudio } from './audio.js';

const canvas=document.getElementById('game'), ctx=canvas.getContext('2d');
const status=document.getElementById('status');
const input=new Input(canvas), audio=new GameAudio();
const params=new URLSearchParams(location.search);
const shot=params.get('shot'), seed=Number(params.get('seed')||1);

const save=JSON.parse(localStorage.getItem('cloud-farmer')||'{"coins":0,"unlocked":1,"plane":"pip","upgrades":{}}');
const state={
  screen: shot?'flying':'menu', mode:'campaign', missionN:1,
  mission:null, world:null, plane:null, map:MAPS[0],
  camera: shot==='cockpit'?'cockpit':'chase',
  coins:save.coins||0, timeLeft:0, banner:'', bannerColor:'#ffe14d',
  objective:'', hail:false, boltFlash:0, stalled:false, autopilot:false,
  result:null, t:0, frozen:!!shot, greenSeen:new Set(),
  hangarMsg:'press Q W E R T to buy an upgrade with sortie coins.',
};
function persist(){ localStorage.setItem('cloud-farmer',JSON.stringify({
  coins:state.coins, unlocked:save.unlocked, plane:save.plane, upgrades:save.upgrades })); }

function startMission(mode=state.mode, n=state.missionN){
  state.mode=mode; state.missionN=n;
  state.mission=missionForMode(mode,n);
  state.map=mapById(state.mission.mapId);
  state.world=makeWorld(state.mission,seed);
  state.plane=newPlane(planeById(save.plane),save.upgrades);
  state.plane.water=Math.round(state.plane.waterMax*0.35);
  state.timeLeft=state.mission.timeSec;
  state.screen='flying'; state.result=null; state.greenSeen=new Set();
  state.banner=`☁ ${state.mission.title.toUpperCase()} · ${state.map.name.toUpperCase()}`;
  state.objective=state.mission.brief;
  status.textContent=`${state.mission.title}. ${state.mission.brief}`;
  audio.ensure();
}

function stageShot(){
  const n = shot==='storm'?5 : shot==='landing'?1 : 19;
  startMission('campaign',n);
  const p=state.plane, w=state.world;
  const thirsty=w.fields.filter(f=>f.thirsty);
  const spots=[[-820,-520,16],[720,-340,92],[-680,520,88],[760,760,22],[-760,1500,64],[720,1750,12]];
  spots.forEach(([x,z,wet],i)=>{ if(thirsty[i]) Object.assign(thirsty[i],{x,z,wet}); });
  if(shot==='cover'){
    Object.assign(p,{x:-540,z:-1550,altFt:1380,heading:10,speedKt:109,throttle:0.78,bank:-13,pitch:2,
      water:Math.round(p.waterMax*0.72),raining:true,gear:false});
    w.clouds.forEach((c,i)=>Object.assign(c,{x:-1600+i*760,z:3400+i*420,altFt:2300,water:120}));
    w.clouds[0]&&Object.assign(w.clouds[0],{x:520,z:900,altFt:2050,water:150,waterMax:180});
    w.clouds[1]&&Object.assign(w.clouds[1],{x:-1350,z:1900,altFt:2250,water:130});
    thirsty.slice(6,11).forEach(f=>f.wet=88);
    state.banner='🌧 RAINING! FIELDS 7/16 GREEN';
    state.objective='Scoop a cloud, rain on thirsty fields, land home.';
  }else if(shot==='cockpit'){
    Object.assign(p,{x:0,z:-1350,altFt:1120,heading:0,speedKt:102,throttle:0.7,bank:6,pitch:1,
      water:Math.round(p.waterMax*0.55),gear:true});
    w.clouds[0]&&Object.assign(w.clouds[0],{x:-520,z:900,altFt:1850,water:160});
    state.banner='☁ COCKPIT · HOME STRIP AHEAD';
  }else if(shot==='storm'){
    const boss=w.bossCloud;
    w.clouds.forEach((c,i)=>{if(!c.boss)Object.assign(c,{x:-2200+i*900,z:3600+i*500,altFt:2600});});
    if(boss) Object.assign(boss,{x:680,z:1850,altFt:2250,water:390});
    Object.assign(p,{x:-160,z:-420,altFt:1980,heading:14,speedKt:116,throttle:0.86,bank:-24,pitch:3,
      water:Math.round(p.waterMax*0.4),gear:false,hull:Math.round(p.hullMax*0.78)});
    state.hail=true; state.boltFlash=0.75;
    state.banner='⚡ OLD GRUMBLE — SCOOP HIS HEART, DODGE THE BOLT';
    state.objective='Boss cloud-water is rich. Its lightning ring is not.';
  }else if(shot==='landing'){
    Object.assign(p,{x:24,z:-700,altFt:300,heading:1,speedKt:84,throttle:0.34,bank:2,pitch:-3,
      water:12,fuel:16,gear:true,vsFpm:-420});
    state.banner='🛬 FINAL · FUEL 16 · LAND SOON';
    state.objective='Grease it: gentle sink, on speed, on the centreline.';
  }
  state.timeLeft=state.mission.timeSec-73;
}
if(shot) stageShot(); else { state.mission=MISSIONS[0]; state.map=mapById(state.mission.mapId);
  state.world=makeWorld(state.mission,seed); state.plane=newPlane(planeById(save.plane),save.upgrades); }

function nearest(list,filter=()=>true){
  let best=null,bd=1e18;
  for(const item of list){ if(!filter(item)) continue;
    const d=distanceM(state.plane,item); if(d<bd){bd=d;best=item;} }
  return best;
}
function autopilotTarget(){
  const p=state.plane,m=state.mission;
  const quotaDone=m.fields===0||greenCount(state.world.fields,m.targetWet)>=m.fields;
  if(quotaDone){ const dThr=Math.max(0,-380-p.z);
      return {x:0,z:900,altFt:Math.min(700,4+dThr*0.27),brake:true}; }
  if(p.water<p.waterMax*0.3){
    const c=nearest(state.world.clouds,c=>c.water>12);
    if(c) return {...c,altFt:c.altFt};
  }
  const f=nearest(state.world.fields,f=>f.thirsty&&f.wet<m.targetWet);
  if(f) return {...f,altFt:950,rain:p.water>2&&distanceM(p,f)<520};
  return {...state.world.runway,altFt:400};
}

function finish(kind,detail){
  if(state.screen==='done') return;
  state.screen='done';
  const m=state.mission, green=greenCount(state.world.fields,m.targetWet);
  const quota=m.fields===0||green>=m.fields;
  const won=kind==='landed'&&quota;
  const reward=won?m.reward+green*18+(detail?.score||0)*2:green*10;
  state.coins+=reward; if(won) save.unlocked=Math.max(save.unlocked,Math.min(24,state.missionN+1));
  persist();
  state.result={kind,won,green,reward,landing:detail,
    title:won?'🌧 HARVEST SAVED!':kind==='landed'?'LANDED — FIELDS STILL THIRSTY':
      kind==='crashed'?'💥 DOWN IN THE DIRT':'⏱ OUT OF TIME'};
  status.textContent=state.result.title;
  if(won) audio.chime(); else audio.thunder();
}

function update(dt){
  if(state.screen!=='flying'||state.frozen) return;
  const p=state.plane,m=state.mission;
  if(input.take('KeyC')) state.camera=state.camera==='chase'?'cockpit':'chase';
  if(input.take('KeyG')) p.gear=!p.gear;
  if(input.take('KeyM')) audio.toggleMute();
  if(input.take('KeyA')) state.autopilot=!state.autopilot;
  if(input.take('KeyP')) state.paused=!state.paused;
  if(state.paused) return;
  let ctl=input.read();
  if(state.autopilot){ const a=autopilotInput(p,autopilotTarget()); ctl={...ctl,...a}; }
  p.raining=!!ctl.rain;
  stepFlight(p,ctl,dt,{windKt:m.windKt,windFrom:250+Math.sin(state.t/17)*35});
  stepWorld(state.world,dt,m);
  state.timeLeft-=dt; state.boltFlash=Math.max(0,state.boltFlash-dt*2.4);
  state.stalled=p.stalled;

  let scooping=false;
  for(const c of state.world.clouds){
    const r=scoopCloud(p,c,dt,save.upgrades);
    if(r.scooped>0) scooping=true;
    if(r.bolt){ state.boltFlash=1; audio.thunder();
      state.banner='⚡ BOLT! HULL -9 — SCOOP THE EDGE, NOT THE CORE'; }
  }
  p.scooping=scooping;
  const boss=state.world.bossCloud;
  state.hail=!!boss&&distanceM(p,boss)<boss.radiusM*1.25&&Math.abs(p.altFt-boss.altFt)<700;
  if(state.hail&&Math.random()<dt*0.5) p.hull=Math.max(0,p.hull-1);

  const before=new Set(state.world.fields.filter(f=>f.thirsty&&f.wet>=m.targetWet).map(f=>f.id));
  makeRain(p,state.world.fields,dt,save.upgrades,state.map.rain);
  for(const f of state.world.fields){
    if(f.thirsty&&f.wet>=m.targetWet&&!before.has(f.id)&&!state.greenSeen.has(f.id)){
      state.greenSeen.add(f.id); audio.chime();
      const green=greenCount(state.world.fields,m.targetWet);
      state.banner=m.fields&&green>=m.fields?'✓ ALL FIELDS GREEN — LAND ON THE HOME STRIP!':
        `🌱 ${f.crop.toUpperCase()} FIELD GREEN! ${green}/${m.fields}`;
      state.bannerColor='#2ee6a8';
    }
  }
  audio.update(p.throttle,p.speedKt,p.raining);

  if(p.altFt<=4){
    if(onRunway(p,state.world.runway)&&p.speedKt<138){
      const grade=gradeLanding(p,state.world.runway);
      p.landed=true; audio.thump(); finish('landed',grade);
    }else if(p.speedKt>42||Math.abs(p.vsFpm)>1150){ p.crashed=true; finish('crashed'); }
    else { p.altFt=4; p.vsFpm=Math.max(p.vsFpm,0); }
  }
  if(p.hull<=0) finish('crashed');
  if(state.timeLeft<=0&&m.timeSec<9000) finish('time');
}

// Hangar: the 5 upgrades physics already honours (tank/scoop/nozzle/hull/
// fuel) are bought here with sortie coins, persisted, and fitted to the
// preview aircraft immediately so the bigger tank is visible before takeoff.
const HANGAR_KEYS=['KeyQ','KeyW','KeyE','KeyR','KeyT'];
const HANGAR_SHORT={tank:'WATER TANK',scoop:'WIDE SCOOP',nozzle:'RAIN NOZZLES',
  hull:'STORM PLATING',fuel:'LONG-RANGE FUEL'};
function tryBuyUpgrade(i){
  const u=UPGRADES[i]; if(!u) return;
  const r=purchaseUpgrade(save.upgrades,state.coins,u.id);
  if(r.ok){
    state.coins=r.coins; save.upgrades=r.upgrades; persist();
    state.plane=newPlane(planeById(save.plane),save.upgrades);
    state.hangarMsg=`✓ ${u.name} fitted — ${u.blurb} 🪙 ${state.coins} left.`;
    audio.ensure(); audio.chime();
  }else if(r.reason==='owned'){
    state.hangarMsg=`✓ ${u.name} is already fitted.`;
  }else{
    state.hangarMsg=`${u.name} costs 🪙 ${u.cost} — you need 🪙 ${r.short} more. Green fields, then land.`;
    audio.ensure(); audio.thunder();
  }
  status.textContent=state.hangarMsg;
}
function drawHangar(W,H){
  const top=H*0.42+5*52+14, chipW=Math.min(238,(W-72)/5-8), chipH=114;
  const totalW=chipW*5+8*4, x0=W/2-totalW/2;
  ctx.textAlign='center'; ctx.font='800 16px system-ui';
  ctx.fillStyle='#ffe14d';
  ctx.fillText(`🔧 HANGAR · 🪙 ${state.coins} · ${state.hangarMsg}`,W/2,top);
  UPGRADES.forEach((u,i)=>{
    const x=x0+i*(chipW+8), y=top+12, owned=!!save.upgrades[u.id];
    const afford=state.coins>=u.cost;
    ctx.fillStyle=owned?'rgba(14,80,52,0.92)':'rgba(8,28,44,0.88)';
    ctx.beginPath(); ctx.roundRect(x,y,chipW,chipH,14); ctx.fill();
    ctx.strokeStyle=owned?'#2ee6a8':afford?'#ffe14d':'rgba(140,170,190,0.55)';
    ctx.lineWidth=owned||afford?3:2; ctx.stroke();
    ctx.textAlign='center';
    ctx.fillStyle='#0b2233'; ctx.beginPath(); ctx.roundRect(x+chipW/2-17,y+8,34,24,7);
    ctx.fillStyle=owned?'#2ee6a8':afford?'#ffe14d':'#9db8c6'; ctx.fill();
    ctx.fillStyle='#0b2233'; ctx.font='900 16px system-ui';
    ctx.fillText('QWERT'[i],x+chipW/2,y+26);
    ctx.fillStyle='#fff'; ctx.font='900 15px system-ui';
    ctx.fillText(HANGAR_SHORT[u.id],x+chipW/2,y+52);
    ctx.fillStyle='#cfeaff'; ctx.font='600 12px system-ui';
    wrapText(u.blurb,24).slice(0,2).forEach((line,j)=>
      ctx.fillText(line,x+chipW/2,y+68+j*14));
    ctx.font='900 15px system-ui';
    ctx.fillStyle=owned?'#2ee6a8':afford?'#ffe14d':'#ff9d94';
    ctx.fillText(owned?'✓ FITTED':`🪙 ${u.cost}`,x+chipW/2,y+chipH-8);
  });
}

function drawMenu(W,H){
  ctx.fillStyle='rgba(6,24,40,0.55)'; ctx.fillRect(0,0,W,H);
  ctx.textAlign='center';
  ctx.fillStyle='#ffe14d'; ctx.font=`900 ${Math.min(84,W*0.075)}px system-ui`;
  ctx.fillText('CLOUD FARMER',W/2,H*0.20);
  ctx.fillStyle='#fff'; ctx.font='800 27px system-ui';
  ctx.fillText('Make rain where fields thirst.',W/2,H*0.20+44);
  ctx.font='600 18px system-ui'; ctx.fillStyle='#cfeaff';
  ctx.fillText('Scoop storm clouds · rain cracked fields green · dodge boss bolts · land home',W/2,H*0.20+76);
  const lines=[
    `ENTER — fly Mission ${state.missionN}: ${MISSIONS[state.missionN-1].title} (${MISSIONS[state.missionN-1].mapName})`,
    '1–6 choose mode: '+MODES.map((m,i)=>`${i+1} ${m.name}`).join(' · '),
    '←/→ mission · ↑/↓ aircraft: '+planeById(save.plane).name+` · 🪙 ${state.coins}`,
    '24 missions · 6 maps · 6 modes · 5 boss storms · 6 aircraft · 5 upgrades',
    CONTROLS_LINE+' · A autopilot · P pause · M mute',
  ];
  ctx.font='700 19px system-ui';
  lines.forEach((line,i)=>{
    const w=ctx.measureText(line).width+36;
    ctx.fillStyle='rgba(8,28,44,0.82)';
    ctx.beginPath(); ctx.roundRect(W/2-w/2,H*0.42+i*52-30,w,42,21); ctx.fill();
    ctx.strokeStyle='rgba(140,220,255,0.6)'; ctx.stroke();
    ctx.fillStyle=i===0?'#2ee6a8':'#fff'; ctx.fillText(line,W/2,H*0.42+i*52);
  });
  drawHangar(W,H);
}
function drawDone(W,H){
  const r=state.result; if(!r) return;
  ctx.fillStyle='rgba(6,24,40,0.62)'; ctx.fillRect(0,0,W,H);
  ctx.textAlign='center'; ctx.fillStyle=r.won?'#2ee6a8':'#ffb300';
  ctx.font='900 56px system-ui'; ctx.fillText(r.title,W/2,H*0.34);
  ctx.fillStyle='#fff'; ctx.font='800 26px system-ui';
  const lines=[`Fields green: ${r.green}${state.mission.fields?'/'+state.mission.fields:''} · Reward 🪙 ${r.reward}`];
  if(r.landing) lines.push(`Touchdown ${r.landing.score}/100 ${r.landing.word} · sink ${r.landing.sinkFpm}fpm · align ${r.landing.alignDeg}°`);
  lines.push('ENTER — next sortie · ESC — menu');
  lines.forEach((line,i)=>ctx.fillText(line,W/2,H*0.34+56+i*40));
}

function draw(){
  const W=canvas.width,H=canvas.height,p=state.plane;
  const project=makeProjector(p,W,H);
  drawSky(ctx,W,H,state.map,state.t,state.hail);
  drawGround(ctx,W,H,state.world,state.map,project,p);
  drawClouds(ctx,state.world,project,state.t,p);
  if(state.camera==='cockpit') drawCockpit(ctx,W,H,p,state.t);
  else drawPlane(ctx,W,H,p,state.t);
  drawWeather(ctx,W,H,state,state.t);
  if(state.screen==='flying') drawHud(ctx,W,H,state);
  if(state.screen==='menu') drawMenu(W,H);
  if(state.screen==='done'){ drawHud(ctx,W,H,state); drawDone(W,H); }
  if(state.paused){ ctx.fillStyle='#fff'; ctx.font='900 44px system-ui';
    ctx.textAlign='center'; ctx.fillText('PAUSED',W/2,H/2); }
}

function resize(){
  const dpr=Math.min(2,devicePixelRatio||1);
  canvas.width=Math.round(innerWidth*dpr); canvas.height=Math.round(innerHeight*dpr);
}
addEventListener('resize',resize); resize();
if(shot){ canvas.width=1280; canvas.height=800; }

let last=performance.now();
function frame(now){
  const dt=Math.min(0.05,(now-last)/1000); last=now;
  if(!state.frozen) state.t+=dt;
  if(state.screen==='menu'){
    for(let i=0;i<6;i++) if(input.take('Digit'+(i+1))) state.mode=MODES[i].id;
    HANGAR_KEYS.forEach((key,i)=>{ if(input.take(key)) tryBuyUpgrade(i); });
    if(input.take('ArrowRight')) state.missionN=Math.min(save.unlocked,state.missionN+1);
    if(input.take('ArrowLeft')) state.missionN=Math.max(1,state.missionN-1);
    if(input.take('ArrowUp')||input.take('ArrowDown')){
      const owned=PLANES.filter(pl=>state.coins>=pl.cost||pl.id===save.plane);
      const idx=owned.findIndex(pl=>pl.id===save.plane);
      save.plane=owned[(idx+1)%owned.length].id; persist();
    }
    if(input.take('Enter')||input.take('Space')) startMission();
  }else if(state.screen==='done'){
    if(input.take('Enter')) startMission(state.mode,Math.min(24,state.missionN+(state.result?.won?1:0)));
    if(input.take('Escape')) state.screen='menu';
  }
  update(dt); draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
export { state, startMission };
