// Flight model: throttle, bank turns, pitch/speed trade, stall, wind,
// cloud scooping, rain-making, fuel/hull decisions and graded landings.
// Pure functions — the same code flies the game and passes test.mjs.
import { clamp, wrapDeg, angDiff } from './config.js';

export const FT_PER_M = 3.28084;
export function newPlane(spec, upgrades={}){
  return {
    x:0, z:-2600, altFt:1450, heading:0, speedKt:spec.speed*0.82,
    throttle:0.72, bank:0, pitch:0, vsFpm:0,
    fuel:spec.tank + (upgrades.fuel?35:0), fuelMax:spec.tank + (upgrades.fuel?35:0),
    water:0, waterMax:spec.water + (upgrades.tank?40:0),
    hull:spec.hull + (upgrades.hull?40:0), hullMax:spec.hull + (upgrades.hull?40:0),
    gear:true, raining:false, scooping:false, stalled:false, landed:false, crashed:false,
    spec,
  };
}

// input: {roll -1..1, pitch -1..1, throttleDelta, boost, brake, rain}
export function stepFlight(p, input, dt, env={}){
  const spec = p.spec, windKt = env.windKt||0, windFrom = env.windFrom??270;
  p.throttle = clamp(p.throttle + (input.throttleDelta||0)*dt*0.55, 0, 1);
  const targetBank = (input.roll||0) * 52;
  p.bank += (targetBank - p.bank) * Math.min(1, dt*3.2);
  p.pitch += ((input.pitch||0)*14 - p.pitch) * Math.min(1, dt*2.6);

  const turnRate = Math.tan(p.bank*Math.PI/180) * 1091 / Math.max(45,p.speedKt) * spec.agility;
  p.heading = wrapDeg(p.heading + turnRate*dt);

  // Pitch trades speed for height; throttle and drag settle the rest.
  const thrust = p.throttle * spec.speed * 1.18 + (input.boost?26:0);
  const drag = p.speedKt * (0.62 + Math.abs(p.bank)/160 + (p.gear?0.05:0) + (input.brake?0.55:0));
  p.speedKt += ((thrust - drag) * 0.55 - p.pitch * 1.15) * dt;
  p.speedKt = clamp(p.speedKt, 0, spec.speed*1.45);

  p.stalled = p.speedKt < spec.stall && p.altFt > 30;
  const climbScale = clamp((p.speedKt - spec.stall*0.7)/55, 0, 1.6);
  p.vsFpm = p.pitch * 540 * climbScale - (p.stalled ? 1500 : 0)
          + (p.throttle-0.45) * 900 * climbScale;
  p.altFt = Math.max(0, p.altFt + p.vsFpm/60*dt);

  const ms = p.speedKt * 0.514444;
  const rad = p.heading*Math.PI/180;
  const windRad = (windFrom+180)*Math.PI/180, windMs = windKt*0.514444;
  p.x += (Math.sin(rad)*ms + Math.sin(windRad)*windMs) * dt;
  p.z += (Math.cos(rad)*ms + Math.cos(windRad)*windMs) * dt;

  const burn = (0.55 + p.throttle*1.5 + (input.boost?1.1:0)) * dt * 0.16;
  p.fuel = Math.max(0, p.fuel - burn);
  if(p.fuel<=0){ p.throttle=0; }
  return p;
}

export function distanceM(a,b){ return Math.hypot(a.x-b.x, a.z-b.z); }

// Scooping: fly through a cloud at its altitude band to fill the tank.
// The boss core is richer but its lightning ring bites.
export function scoopCloud(p, cloud, dt, upgrades={}){
  const d = distanceM(p, cloud);
  const inBand = Math.abs(p.altFt - cloud.altFt) < 420;
  if(d > cloud.radiusM || !inBand || cloud.water<=0 || p.water>=p.waterMax){
    p.scooping=false; return {scooped:0, bolt:false};
  }
  const rate = (cloud.boss?34:24) * (upgrades.scoop?1.6:1);
  const got = Math.min(rate*dt, cloud.water, p.waterMax-p.water);
  cloud.water -= got; p.water += got; p.scooping = got>0;
  let bolt=false;
  if(cloud.boss && d < cloud.radiusM*0.42){
    cloud.charge = (cloud.charge||0) + dt;
    if(cloud.charge > 1.15){ cloud.charge=0; bolt=true; p.hull=Math.max(0,p.hull-9); }
  }
  return {scooped:got, bolt};
}

// Raining: spend tank water to wet every field under the swath. Low and
// slow rains precisely; high and fast spreads thin and wastes water.
export function makeRain(p, fields, dt, upgrades={}, mapRain=1){
  if(!p.raining || p.water<=0) return {spent:0, wetted:[]};
  const spend = Math.min(p.water, 5*dt);
  p.water -= spend;
  const swath = (upgrades.nozzle?430:300) * clamp(900/Math.max(300,p.altFt),0.55,1.5);
  const strength = spend * 3.6 * mapRain * clamp(130/Math.max(60,p.speedKt),0.6,1.6);
  const wetted=[];
  for(const f of fields){
    const d = distanceM(p,f);
    if(d < swath + f.radiusM){
      const gain = strength * (1 - d/(swath+f.radiusM)*0.55);
      f.wet = clamp(f.wet + gain, 0, 100);
      if(gain>0.01) wetted.push(f);
    }
  }
  return {spent:spend, wetted};
}

export function greenCount(fields, targetWet){
  return fields.filter(f=>f.thirsty && f.wet>=targetWet).length;
}

// Touchdown grading: sink rate, speed, alignment with the strip, centreline.
export function gradeLanding(p, runway){
  const align = Math.abs(angDiff(p.heading, runway.heading));
  const lateral = Math.abs((p.x-runway.x)*Math.cos(runway.heading*Math.PI/180)
                         - (p.z-runway.z)*Math.sin(runway.heading*Math.PI/180));
  const sink = Math.abs(Math.min(0,p.vsFpm));
  let score = 100;
  score -= clamp((sink-220)/14, 0, 45);
  score -= clamp((p.speedKt-92)/2.2, 0, 30);
  score -= clamp((align-4)*2.4, 0, 35);
  score -= clamp((lateral-18)/3.2, 0, 30);
  if(!p.gear) score -= 40;
  score = Math.round(clamp(score,0,100));
  const word = score>=88?'GREASED IT':score>=70?'SMOOTH':score>=50?'FIRM':score>=30?'ROUGH':'HARD ARRIVAL';
  return {score, word, sinkFpm:Math.round(sink), alignDeg:Math.round(align), lateralM:Math.round(lateral)};
}

export function onRunway(p, runway){
  const rad = runway.heading*Math.PI/180;
  const dx=p.x-runway.x, dz=p.z-runway.z;
  const along = dx*Math.sin(rad)+dz*Math.cos(rad);
  const across = dx*Math.cos(rad)-dz*Math.sin(rad);
  return Math.abs(along) < runway.lengthM/2 && Math.abs(across) < runway.widthM/2+14;
}

// Heading-hold autopilot used by tests (and the in-game A key): proves a
// human-discipline course — cloud, fields, runway — is flyable end to end.
export function autopilotInput(p, target){
  const want = wrapDeg(Math.atan2(target.x-p.x, target.z-p.z)*180/Math.PI);
  const err = angDiff(want, p.heading);
  const altErr = (target.altFt??p.altFt) - p.altFt;
  return {
    roll: clamp(err/8,-1,1),
    pitch: target.brake&&p.altFt<170 ? -0.30 : clamp(altErr/140,-0.9,0.9),
    throttleDelta: target.brake&&p.speedKt>78 ? -0.9
      : p.speedKt < 96 ? 0.6 : p.speedKt > 122 ? -0.6 : 0,
    rain: !!target.rain, boost:false, brake: !!target.brake,
  };
}
