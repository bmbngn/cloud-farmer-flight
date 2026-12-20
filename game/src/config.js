// CLOUD FARMER — static data: maps, aircraft, modes, storm bosses, upgrades.
// You scoop storm clouds and rain on thirsty fields below.

export const MAPS = [
  { id:'delta',   name:'Patchwork Delta', sky:['#2fb9e8','#bff3ff'], ground:'#58b84c', dry:'#e08a2e', wet:'#2f9e44', water:'#1b9bd8', hill:'#2e7d5b', sun:'#fff3b0', wind:6,  rain:1.0 },
  { id:'oasis',   name:'Saffron Oasis',   sky:['#ffb03a','#ffe9b8'], ground:'#e3b959', dry:'#c96a1e', wet:'#57a83c', water:'#25b6c9', hill:'#b57a35', sun:'#ffffff', wind:10, rain:0.85 },
  { id:'fjord',   name:'Glacier Melt',    sky:['#7fd4ff','#e8fbff'], ground:'#bfe8d8', dry:'#d9a441', wet:'#35b06a', water:'#2a7fd4', hill:'#eaf7ff', sun:'#ffffff', wind:12, rain:0.9 },
  { id:'coast',   name:'Monsoon Coast',   sky:['#2a7fd4','#a8e6ff'], ground:'#3fae5a', dry:'#dd8a2a', wet:'#1f8f3e', water:'#0f6fb8', hill:'#256b4a', sun:'#fff8c9', wind:18, rain:1.25 },
  { id:'canyon',  name:'Red Canyon Farms',sky:['#ff8a5c','#ffd9a8'], ground:'#c96f3a', dry:'#a84e18', wet:'#4da63e', water:'#2bb3c0', hill:'#8f3f22', sun:'#fff3b0', wind:14, rain:0.8 },
  { id:'aurora',  name:'Aurora Night Farm',sky:['#14265e','#3a7bd5'],ground:'#2c6e4e', dry:'#c97a26', wet:'#3ecf6e', water:'#1c4f9e', hill:'#1d3a5f', sun:'#d8f7ff', wind:8,  rain:1.1 },
];

export const PLANES = [
  { id:'pip',    name:'Pip Cropduster', color:'#ffcf2e', accent:'#e33f2e', speed:118, agility:1.15, tank:70,  water:60,  hull:80,  stall:52, cost:0 },
  { id:'mule',   name:'Mule Rainhauler',color:'#22b8a6', accent:'#ff7a1a', speed:104, agility:0.9,  tank:95,  water:110, hull:110, stall:48, cost:300 },
  { id:'swift',  name:'Swift Seeder',   color:'#ff4f9a', accent:'#ffe14d', speed:142, agility:1.35, tank:62,  water:55,  hull:70,  stall:58, cost:650 },
  { id:'bison',  name:'Bison Tanker',   color:'#7c4dff', accent:'#2ee6a8', speed:96,  agility:0.78, tank:130, water:170, hull:150, stall:44, cost:1100 },
  { id:'kite',   name:'Kite Glider',    color:'#f4fbff', accent:'#ff4f4f', speed:88,  agility:1.5,  tank:45,  water:80,  hull:60,  stall:38, cost:1500 },
  { id:'royal',  name:'Royal Monsoon',  color:'#ffb300', accent:'#7c1d9e', speed:132, agility:1.25, tank:115, water:150, hull:130, stall:50, cost:2400 },
];

export const MODES = [
  { id:'campaign', name:'Campaign',       blurb:'24 sorties: green the fields, then land home.' },
  { id:'rush',     name:'Rain Rush',      blurb:'90 seconds. How many fields can you turn green?' },
  { id:'drought',  name:'Drought Rescue', blurb:'Fields dry out as you fly. Keep ahead of the sun.' },
  { id:'storm',    name:'Storm Harvest',  blurb:'Scoop the boss thunderhead without taking a bolt.' },
  { id:'school',   name:'Landing School', blurb:'Touchdown drills: sink, speed and alignment graded.' },
  { id:'free',     name:'Free Flight',    blurb:'No clock, no quota. Make weather where you like.' },
];

export const BOSSES = [
  { id:'grumble', name:'OLD GRUMBLE',  color:'#5b6ee1', bolts:1, drift:4,  hp:3, blurb:'A slow thunderhead with one jealous bolt.' },
  { id:'widow',   name:'HAIL WIDOW',   color:'#8e44ad', bolts:2, drift:7,  hp:4, blurb:'Hail curtains guard her sweetest cloud-water.' },
  { id:'twins',   name:'THE TWINS',    color:'#2471a3', bolts:2, drift:9,  hp:5, blurb:'Two cores, one temper, crosswinds between.' },
  { id:'king',    name:'MONSOON KING', color:'#1a5276', bolts:3, drift:11, hp:6, blurb:'He owns the coast and charges lightning rent.' },
  { id:'mother',  name:'MOTHER STORM', color:'#4a235a', bolts:4, drift:13, hp:8, blurb:'The sky itself, raining sideways. Scoop her heart.' },
];

export const UPGRADES = [
  { id:'tank',  name:'Bigger Water Tank', cost:250, blurb:'+40 cloud-water capacity.' },
  { id:'scoop', name:'Wide Scoop Mouth',  cost:250, blurb:'Scoop clouds 60% faster.' },
  { id:'nozzle',name:'Rain Nozzles',      cost:300, blurb:'Rain covers a wider swath of field.' },
  { id:'hull',  name:'Storm Plating',     cost:300, blurb:'+40 hull against hail and bolts.' },
  { id:'fuel',  name:'Long-Range Tank',   cost:350, blurb:'+35 fuel for long sorties.' },
];

export const FIELD_NAMES = ['Wheat','Rice','Melon','Maize','Beans','Sunflower','Pepper','Lotus','Barley','Pumpkin','Onion','Tea'];
export const CLOUD_NAMES = ['Puff','Cumulus','Nimbus','Anvil','Mare','Tower','Drifter','Bell','Sail','Crown'];

// Hangar purchase, pure so tests can prove the economy: an upgrade is
// bought once with sortie coins, never twice, never on credit. Returns a
// NEW upgrades object on success so the caller can persist it as-is.
export function purchaseUpgrade(upgrades={}, coins=0, id){
  const u=UPGRADES.find(x=>x.id===id);
  if(!u) return { ok:false, reason:'unknown', coins, upgrades };
  if(upgrades[id]) return { ok:false, reason:'owned', coins, upgrades, upgrade:u };
  if(coins<u.cost) return { ok:false, reason:'poor', coins, upgrades, upgrade:u, short:u.cost-coins };
  return { ok:true, reason:'bought', coins:coins-u.cost,
    upgrades:{...upgrades,[id]:true}, upgrade:u };
}

export function mapById(id){ return MAPS.find(m=>m.id===id) || MAPS[0]; }
export function planeById(id){ return PLANES.find(p=>p.id===id) || PLANES[0]; }
export function bossForMission(n){ return n % 5 === 4 ? BOSSES[Math.min(BOSSES.length-1, Math.floor(n/5))] : null; }

// Deterministic seeded RNG so missions, tests and screenshots agree.
export function makeRng(seed){
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
export const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
export const lerp = (a,b,t)=>a+(b-a)*t;
export const wrapDeg = d=>((d%360)+360)%360;
export const angDiff = (a,b)=>{ let d=wrapDeg(a-b); return d>180?d-360:d; };
