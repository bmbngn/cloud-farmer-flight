// 24 campaign sorties. Each mission: green N thirsty fields to a target
// wetness by scooping cloud-water and raining it down, then land on the
// home runway before fuel or hull runs out. Every fifth is a boss storm.
import { MAPS, bossForMission } from './config.js';

const TITLES = [
  'First Rain','Thirsty Wheat','Two Clouds','The Dry Corner','OLD GRUMBLE',
  'Oasis Run','Melon Weather','Crosswind Lesson','HAIL WIDOW','Fjord Melt',
  'Thin Air, Full Tank','Night Shift','THE TWINS','Coast Watch','Salt and Sun',
  'Canyon Heat','MONSOON KING','Last Light','Aurora Rows','Dry Season',
  'The Long Scoop','Hail Season','MOTHER STORM','Harvest Home',
];

export function makeMissions(){
  return TITLES.map((title,i)=>{
    const map = MAPS[i % MAPS.length];
    const boss = bossForMission(i);
    return {
      n:i+1, title, mapId:map.id, mapName:map.name, boss,
      fields: 6 + Math.floor(i*0.55),          // thirsty fields to green
      targetWet: 62 + Math.min(30, i),          // % wetness that counts green
      clouds: 5 + Math.floor(i/3),
      windKt: map.wind + Math.floor(i/2),
      timeSec: 320 + i*10,
      fuel: 100,
      reward: 120 + i*35 + (boss?250:0),
      brief: boss
        ? `${boss.name} guards the wettest cloud. Scoop its heart, dodge its bolts, green ${6+Math.floor(i*0.55)} fields, land home.`
        : `Green ${6+Math.floor(i*0.55)} ${map.name} fields to ${62+Math.min(30,i)}% wet, then land on the home strip.`,
    };
  });
}
export const MISSIONS = makeMissions();

export function missionForMode(modeId, n){
  const base = MISSIONS[Math.min(MISSIONS.length-1, Math.max(0,n-1))];
  if(modeId==='rush')    return {...base, title:'Rain Rush', timeSec:90, fields:99, brief:'90 seconds: green as many fields as you can, then land if you dare.'};
  if(modeId==='drought') return {...base, title:'Drought Rescue', dryRate:0.55, brief:'Fields dry out under the sun. Stay ahead of the drought, then land.'};
  if(modeId==='storm')   return {...base, title:'Storm Harvest', boss:base.boss||{name:'OLD GRUMBLE',color:'#5b6ee1',bolts:2,drift:8,hp:5}, brief:'Scoop the boss thunderhead dry without taking a bolt home.'};
  if(modeId==='school')  return {...base, title:'Landing School', fields:0, brief:'No quota: fly the pattern and grease the touchdown. Sink, speed, alignment.'};
  if(modeId==='free')    return {...base, title:'Free Flight', fields:0, timeSec:9999, brief:'Make weather where you like. Land when you are done.'};
  return base;
}
