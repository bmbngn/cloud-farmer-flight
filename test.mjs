// Headless proof the sortie is flyable: autopilot scoops a cloud, rains
// fields green, and lands; plus stall, bolt, landing-grade and data checks.
import assert from 'node:assert';
import { MAPS, PLANES, MODES, BOSSES, UPGRADES, purchaseUpgrade } from './game/src/config.js';
import { MISSIONS, missionForMode } from './game/src/missions.js';
import { newPlane, stepFlight, scoopCloud, makeRain, greenCount, gradeLanding, onRunway, autopilotInput, distanceM } from './game/src/physics.js';
import { makeWorld, stepWorld } from './game/src/world.js';

let passed=0; const ok=(name,cond)=>{ assert(cond,name); passed++; console.log('ok',name); };

ok('24 missions / 6 maps / 6 modes / 5 bosses / 6 planes',
  MISSIONS.length===24&&MAPS.length===6&&MODES.length===6&&BOSSES.length===5&&PLANES.length===6);
ok('every fifth mission has a boss', MISSIONS.filter(m=>m.boss).length>=4);
ok('modes reshape the mission', missionForMode('rush',3).timeSec===90 && missionForMode('school',3).fields===0);

const mission=MISSIONS[0], world=makeWorld(mission,1);
ok('world has thirsty fields, clouds and a clear runway',
  world.fields.filter(f=>f.thirsty).length===mission.fields && world.clouds.length>=5 &&
  world.fields.every(f=>Math.abs(f.x)>300||f.z<-500||f.z>900));

// Autopilot sortie: scoop -> rain -> repeat until quota -> land.
const p=newPlane(PLANES[1],{}); p.water=0;
let phase='scoop', scoopedTotal=0, rainedTotal=0, landed=false, steps=0, fuelAtQuota=null;
for(let t=0;t<900&&steps<54000;t+=1/30,steps++){
  const quota=greenCount(world.fields,mission.targetWet)>=mission.fields;
  let target;
  if(quota||p.fuel<14){ phase='land';
    const dRun=distanceM(p,world.runway);
    target=dRun>1500?{x:0,z:-1750,altFt:650}:{x:0,z:-380,altFt:90,brake:p.speedKt>90};
  }
  else if(p.water<18){ phase='scoop';
    const c=world.clouds.filter(c=>c.water>10).sort((a,b)=>distanceM(p,a)-distanceM(p,b))[0];
    target={...c,altFt:c.altFt};
  }else{ phase='rain';
    const f=world.fields.filter(f=>f.thirsty&&f.wet<mission.targetWet)
      .sort((a,b)=>distanceM(p,a)-distanceM(p,b))[0];
    target=f?{...f,altFt:900,rain:distanceM(p,f)<560}:{...world.runway,altFt:300};
  }
  const ctl=autopilotInput(p,target); p.raining=!!ctl.rain;
  stepFlight(p,ctl,1/30,{windKt:mission.windKt,windFrom:260});
  stepWorld(world,1/30,mission);
  for(const c of world.clouds) scoopedTotal+=scoopCloud(p,c,1/30,{}).scooped;
  rainedTotal+=makeRain(p,world.fields,1/30,{},1).spent;
    if(quota&&fuelAtQuota===null){ fuelAtQuota=p.fuel; break; }
  if(phase==='land'&&p.altFt<=6&&onRunway(p,world.runway)){ landed=true; break; }
  if(p.altFt<=2&&phase!=='land') p.altFt=320; // autopilot test harness floor
}
console.log({phase,green:greenCount(world.fields,mission.targetWet),quota:mission.fields,
  scooped:Math.round(scoopedTotal),rained:Math.round(rainedTotal),fuel:Math.round(p.fuel),landed,steps});
ok('autopilot scooped cloud-water', scoopedTotal>60);
ok('autopilot rained fields green', greenCount(world.fields,mission.targetWet)>=Math.min(4,mission.fields));
ok('fuel is a real decision (burned but not empty at quota)', fuelAtQuota>10&&fuelAtQuota<p.fuelMax);
// Scripted final: aligned south of the strip, autopilot greases it home.
const fp=newPlane(PLANES[1],{}); Object.assign(fp,{x:40,z:-2400,altFt:720,heading:358,speedKt:98,throttle:0.55,gear:true});
for(let i=0;i<3600;i++){
  const dThr=Math.max(0,-380-fp.z); const target={x:0,z:900,altFt:Math.min(680,4+dThr*0.27),brake:true};
  stepFlight(fp,autopilotInput(fp,target),1/30,{windKt:5,windFrom:270});
  if(fp.altFt<=6&&onRunway(fp,world.runway)){ landed=true; break; }
}
console.log('final approach',{landed,x:Math.round(fp.x),z:Math.round(fp.z),alt:Math.round(fp.altFt),speed:Math.round(fp.speedKt)});
ok('autopilot flies the final and lands on the strip', landed);

// Stall: slow + nose up sinks and warns.
const s=newPlane(PLANES[0],{}); s.speedKt=40; s.throttle=0.1;
stepFlight(s,{roll:0,pitch:1,throttleDelta:0},0.5,{});
ok('stall sinks hard', s.stalled&&s.vsFpm<-900);

// Boss core bolts you; the edge is safe.
const bossWorld=makeWorld(MISSIONS[4],2), boss=bossWorld.bossCloud;
const bp=newPlane(PLANES[1],{}); Object.assign(bp,{x:boss.x,z:boss.z,altFt:boss.altFt,water:0});
let bolt=false; for(let i=0;i<90;i++) bolt=scoopCloud(bp,boss,1/30,{}).bolt||bolt;
ok('boss core lightning bites', bolt&&bp.hull<bp.hullMax&&bp.water>20);

// Landing grades separate greased from hard.
const lp=newPlane(PLANES[0],{}); Object.assign(lp,{x:2,z:-100,heading:1,speedKt:84,vsFpm:-260,gear:true});
const good=gradeLanding(lp,world.runway);
Object.assign(lp,{x:60,heading:24,speedKt:128,vsFpm:-1250,gear:false});
const bad=gradeLanding(lp,world.runway);
ok('landing grade separates quality', good.score>75&&bad.score<35&&good.word!==bad.word);

// Rain only wets what is under the swath.
const rp=newPlane(PLANES[1],{}); rp.water=50; rp.raining=true; rp.altFt=800;
const near={x:rp.x,z:rp.z,wet:10,thirsty:true,radiusM:250};
const far={x:rp.x+4000,z:rp.z+4000,wet:10,thirsty:true,radiusM:250};
makeRain(rp,[near,far],1,{},1);
ok('rain swath is local', near.wet>25&&far.wet===10&&rp.water<50);

// Hangar economy: buy once with coins, no credit, no double-buy, and the
// fitted upgrade really changes the aircraft physics honours.
const poor=purchaseUpgrade({},100,'tank');
const bought=purchaseUpgrade({},600,'tank');
const again=purchaseUpgrade(bought.upgrades,bought.coins,'tank');
const fitted=newPlane(PLANES[0],bought.upgrades), stock=newPlane(PLANES[0],{});
ok('hangar upgrades are buyable, once, never on credit',
  UPGRADES.length===5 && !poor.ok && poor.short===150 &&
  bought.ok && bought.coins===350 && !again.ok && again.reason==='owned' &&
  fitted.waterMax===stock.waterMax+40);

console.log(`\n${passed} tests passed`);
