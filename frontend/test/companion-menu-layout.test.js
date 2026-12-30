import assert from 'node:assert/strict';
import { test } from 'node:test';
import { companionMenuLayout } from '../src/features/ai-interview/companion-menu-layout.ts';

function contained(rect, view) {
  assert.ok(rect.x>=view.x&&rect.y>=view.y);
  assert.ok(rect.x+rect.width<=view.x+view.width+.001);
  assert.ok(rect.y+rect.height<=view.y+view.height+.001);
}
test('speech avoids a nearby open header panel when the opposite side is free',()=>{
  const anchor={x:650,y:340,width:88,height:88},obstacle={x:500,y:60,width:450,height:270};
  const r=companionMenuLayout(anchor,{x:0,y:0,width:1440,height:900},{width:260,height:130},0,undefined,[obstacle]);
  assert.ok(r.menu.y>=obstacle.y+obstacle.height||r.menu.x+r.menu.width<=obstacle.x||r.menu.x>=obstacle.x+obstacle.width);
});
test('quick menu and trigger remain inside all four desktop corners',()=>{
  const view={x:0,y:0,width:1440,height:900};
  for(const x of [8,1344])for(const y of [8,796]){
    const result=companionMenuLayout({x,y,width:88,height:88},view,{width:292,height:340},40);
    contained(result.menu,view);contained(result.trigger,view);
    assert.ok(result.arrowX>=0&&result.arrowX<=result.menu.width);
    assert.ok(result.arrowY>=0&&result.arrowY<=result.menu.height);
  }
});
test('quick menu clamps against the mobile visual viewport including a keyboard offset',()=>{
  for(const width of [360,390]){
    const view={x:12,y:100,width,height:310};
    const result=companionMenuLayout({x:width-70,y:320,width:64,height:64},view,{width:292,height:500},40);
    contained(result.menu,view);contained(result.trigger,view);
    assert.ok(result.menu.height<=290);
  }
});
test('arrow points directly to the character when an unobstructed side is available',()=>{
  const a={x:650,y:600,width:88,height:88};
  const r=companionMenuLayout(a,{x:0,y:0,width:1440,height:900},{width:292,height:300},40);
  assert.equal(r.side,'top');assert.equal(r.arrowY,r.menu.height);
  assert.equal(r.menu.x+r.arrowX,a.x+a.width/2);
  assert.ok(r.menu.y+r.menu.height<a.y);
});
test('large menu never covers the trigger when there is ample vertical space',()=>{
  for(const x of [8,700,1344]){
    const r=companionMenuLayout({x,y:796,width:88,height:88},{x:0,y:0,width:1440,height:900},{width:292,height:340},40);
    assert.ok(r.menu.y+r.menu.height<r.trigger.y);
  }
});
test('controls stay outside the open chat title on desktop and mobile when there is room',()=>{
  for(const [view,chat] of [
    [{x:0,y:0,width:1440,height:900},{x:1048,y:400,width:380,height:480}],
    [{x:0,y:0,width:360,height:780},{x:12,y:220,width:336,height:548}],
  ]){
    const anchor={x:chat.x,y:chat.y,width:88,height:88};
    const result=companionMenuLayout(anchor,view,{width:292,height:340},40,chat);
    contained(result.trigger,view);
    const t=result.trigger;
    assert.ok(t.x+t.width<=chat.x||t.x>=chat.x+chat.width||t.y+t.height<=chat.y||t.y>=chat.y+chat.height);
  }
});
test('seeded edge and size sweep keeps the complete menu inside the viewport',()=>{
  let seed=821;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<1000;i++){
    const view={x:0,y:0,width:280+random()*1400,height:180+random()*900};
    const anchor={x:random()*(view.width-64),y:random()*(view.height-64),width:64,height:64};
    const r=companionMenuLayout(anchor,view,{width:292,height:340},40);
    contained(r.menu,view);contained(r.trigger,view);
  }
});
