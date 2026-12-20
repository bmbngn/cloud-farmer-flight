// World building: patchwork fields, scoopable clouds, a boss thunderhead,
// the home runway (flat strip, no peak to hide it), hills, river, village.
import { makeRng, FIELD_NAMES, CLOUD_NAMES } from './config.js';

export function makeWorld(mission, seed=1){
  const rng = makeRng(seed*7919 + mission.n*104729);
  const fields=[];
  const cols=7, rows=7, cell=620;
  for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
    const x=(c-(cols-1)/2)*cell + (rng()-0.5)*90;
    const z=(r-(rows-1)/2)*cell + 700 + (rng()-0.5)*90;
    if(Math.abs(x)<340 && z>-500 && z<900) continue; // keep the strip clear
    fields.push({
      id:fields.length, x, z, radiusM:250+rng()*70,
      crop:FIELD_NAMES[Math.floor(rng()*FIELD_NAMES.length)],
      wet:Math.round(rng()*26), thirsty:false, hue:rng(),
    });
  }
  // The thirstiest-looking fields are the mission quota.
  const sorted=[...fields].sort((a,b)=>a.wet-b.wet);
  for(let i=0;i<Math.min(mission.fields,sorted.length);i++) sorted[i].thirsty=true;

  const clouds=[];
  for(let i=0;i<mission.clouds;i++){
    const a=rng()*Math.PI*2, d=900+rng()*2400;
    clouds.push({
      id:i, name:CLOUD_NAMES[i%CLOUD_NAMES.length],
      x:Math.sin(a)*d, z:700+Math.cos(a)*d*0.8,
      altFt:1500+rng()*1300, radiusM:420+rng()*260,
      water:90+rng()*90, waterMax:180, boss:false, charge:0, drift:rng()*6-3,
    });
  }
  let bossCloud=null;
  if(mission.boss){
    bossCloud={ id:99, name:mission.boss.name, x:1500, z:2600, altFt:2300,
      radiusM:760, water:420, waterMax:420, boss:true, charge:0,
      drift:mission.boss.drift, bolts:mission.boss.bolts, color:mission.boss.color };
    clouds.push(bossCloud);
  }
  const runway={ x:0, z:0, heading:0, lengthM:1150, widthM:88, name:'HOME STRIP' };
  const hills=Array.from({length:26},(_,i)=>{
    const a=i/26*Math.PI*2+rng()*0.2;
    return {x:Math.sin(a)*(4300+rng()*1600), z:700+Math.cos(a)*(4300+rng()*1600),
            h:280+rng()*620, r:700+rng()*900};
  });
  const houses=Array.from({length:34},()=>({
    x:(rng()-0.5)*3600, z:-900+rng()*3800, s:0.7+rng()*0.9,
    c:['#fff4e0','#ffd9a8','#ffb3a0','#c9ecff'][Math.floor(rng()*4)],
  })).filter(h=>Math.abs(h.x)>260||h.z<-700);
  const trees=Array.from({length:130},()=>({
    x:(rng()-0.5)*5600, z:-1400+rng()*5600, s:0.7+rng()*1.1,
  })).filter(t=>Math.abs(t.x)>180||t.z<-650);
  return {fields, clouds, bossCloud, runway, hills, houses, trees, rng};
}

export function stepWorld(world, dt, mission){
  for(const c of world.clouds){
    c.x += (c.drift||0)*dt;
    if(c.x>4200) c.x=-4200; if(c.x<-4200) c.x=4200;
    if(!c.boss) c.water=Math.min(c.waterMax, c.water + dt*0.55); // clouds refill slowly
  }
  if(mission.dryRate){
    for(const f of world.fields) if(f.thirsty) f.wet=Math.max(0,f.wet-mission.dryRate*dt);
  }
}
