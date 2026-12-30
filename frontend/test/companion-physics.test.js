import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { advancePet, containPet, createPet, dropPet, jumpPet, petBounds, petFrame } from "../src/features/ai-interview/companion-physics.ts";

test("freefall integrates gravity consistently across 60/120 Hz and lands without sinking", () => {
  const b=petBounds(1440,1000,88), a=createPet(400,b), c=createPet(400,b);
  a.y=c.y=b.floor-400;dropPet(a,b,40);dropPet(c,b,40);
  for(let i=0;i<18;i++)advancePet(a,1/60,b);
  for(let i=0;i<36;i++)advancePet(c,1/120,b);
  assert.ok(Math.abs(a.y-c.y)<1e-7);assert.ok(Math.abs(a.x-c.x)<1e-7);
  for(let i=0;i<100;i++){advancePet(a,1/60,b);if(a.mode==='land')break;}
  assert.equal(a.mode,'land');assert.equal(a.y,b.floor);assert.equal(a.vy,0);
});
test("jump uses takeoff, ascent, fall and landing frames; mobile arcs stay small", () => {
  for(const width of [390,1440]){
    const b=petBounds(width,900,64), p=createPet(b.right-20,b);jumpPet(p,b);
    let peak=0;const frames=new Set();
    for(let i=0;i<200;i++){
      advancePet(p,1/120,b);frames.add(petFrame(p).frame);peak=Math.max(peak,b.floor-p.y);
      assert.ok(p.x>=b.left&&p.x<=b.right&&p.y>=b.top&&p.y<=b.floor);
      if(p.mode==='land')break;
    }
    assert.deepEqual([...frames].sort(),[0,1,2,3]);
    assert.ok(width===390?peak<35:peak>80);
  }
});
test("both wall collisions can climb, hang, wave and release into gravity", () => {
  const b=petBounds(1440,900,88);
  for(const facing of [-1,1]){
    const p=createPet(facing===1?b.right-1:b.left+1,b);
    Object.assign(p,{mode:'run',vx:facing*220,facing,duration:5});
    advancePet(p,.02,b,()=>.1);assert.equal(p.mode,'climb');
    assert.equal(p.x,facing===1?b.right:b.left);
    for(let i=0;i<500&&p.mode==='climb';i++)advancePet(p,.02,b,()=>.9);
    assert.equal(p.mode,'hang');assert.ok(p.y<b.floor);
    for(let i=0;i<100&&p.mode==='hang';i++)advancePet(p,.02,b,()=>.9);
    assert.equal(p.mode,'wave');assert.equal(petFrame(p).frame,7);
    for(let i=0;i<100&&p.mode==='wave';i++)advancePet(p,.02,b,()=>.9);
    assert.equal(p.mode,'fall');assert.equal(petFrame(p).frame,2);
  }
});
test("hanging can alternate climb frames on the way down and land", () => {
  const b=petBounds(1440,900,88),p=createPet(b.right,b);
  Object.assign(p,{mode:'hang',y:b.floor-70,age:1,duration:.5,facing:1});
  advancePet(p,.02,b,()=>.1);assert.equal(p.mode,'climb');assert.equal(p.descending,true);
  const frames=new Set();
  for(let i=0;i<120;i++){frames.add(petFrame(p).frame);advancePet(p,.02,b);if(p.mode==='land')break;}
  assert.ok(frames.has(4)&&frames.has(5));assert.equal(p.mode,'land');assert.equal(p.y,b.floor);
});
test("10fps run frames are four genuinely different phases", () => {
  const p=createPet(100,petBounds(1440,900,88));p.mode='run';
  assert.deepEqual([.01,.11,.21,.31,.41].map(age=>{p.age=age;return petFrame(p).frame;}),[0,1,2,3,0]);
});
test("extending a run preserves the gait phase instead of snapping back to frame zero", () => {
  const b=petBounds(1440,900,88),p=createPet(700,b);
  Object.assign(p,{mode:'run',age:2.35,duration:2.34,vx:220});
  advancePet(p,.01,b,()=>.75);
  assert.equal(p.mode,'run');assert.ok(p.age>2.35);assert.equal(petFrame(p).frame,3);
  assert.ok(p.duration>p.age);
});
test("resizing and drag releases clamp safely, including tiny/mobile viewports", () => {
  const p=createPet(1000,petBounds(1440,900,88));p.y=-500;
  const b=petBounds(360,480,64);containPet(p,b);assert.equal(p.x,b.right);assert.equal(p.y,b.top);
  dropPet(p,b,999);assert.equal(p.vx,200);
  assert.ok(b.floor-b.climbTop<=64);assert.ok(b.right-b.left<=140);
});
test("long seeded autonomous simulation visits behaviors and never exits its bounds", () => {
  const b=petBounds(1024,768,88),p=createPet(b.right,b),seen=new Set();let seed=739;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<24000;i++){
    advancePet(p,1/60,b,random);seen.add(p.mode);
    assert.ok(p.x>=b.left&&p.x<=b.right&&p.y>=b.top&&p.y<=b.floor);
    assert.ok(petFrame(p).frame>=0&&petFrame(p).frame<8);
  }
  for(const mode of ['idle','sit','walk','run','jump','fall','land','climb','hang','wave'])assert.ok(seen.has(mode),mode);
});
test("both shipped sheets are RGBA PNGs with exact 4x2 square-cell geometry", () => {
  for(const name of ['locomotion','acrobatics']){
    const bytes=readFileSync(new URL(`../src/assets/mascot/mascot-${name}.png`,import.meta.url));
    assert.equal(bytes.subarray(1,4).toString(),'PNG');
    assert.equal(bytes.readUInt32BE(16),2048);assert.equal(bytes.readUInt32BE(20),1024);
    assert.equal(bytes[25],6);
  }
});
