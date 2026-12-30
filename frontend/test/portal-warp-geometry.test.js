import assert from 'node:assert/strict';
import { test } from 'node:test';
import { containWarpBox, portalDockBox, portalGate, PORTAL_WARP } from '../src/features/ai-interview/portal-warp-geometry.ts';
const contained=(box,view)=>{
  assert.ok(box.x>=view.x&&box.y>=view.y);
  assert.ok(box.x+box.width<=view.x+view.width+.001);
  assert.ok(box.y+box.height<=view.y+view.height+.001);
};
test('portal timings fit the requested phases and total 600ms',()=>{
  assert.ok(PORTAL_WARP.open>=120&&PORTAL_WARP.open<=150);
  assert.ok(PORTAL_WARP.enter>=180&&PORTAL_WARP.enter<=220);
  assert.ok(PORTAL_WARP.emerge>=220&&PORTAL_WARP.emerge<=260);
  assert.equal(PORTAL_WARP.open+PORTAL_WARP.enter+PORTAL_WARP.emerge,PORTAL_WARP.total);
});
test('docked feet meet the top border with a clear viewport above the chat',()=>{
  const view={x:0,y:0,width:1440,height:900},panel={x:1044,y:300,width:380,height:480};
  const box=portalDockBox(panel,view,88);
  contained(box,view);assert.ok(box.y<panel.y);assert.ok(Math.abs(box.y+box.height*.84-panel.y)<.001);
});
test('all viewport edges safely contain traveller and portal on desktop/mobile/keyboard',()=>{
  for(const view of [{x:0,y:0,width:1440,height:900},{x:0,y:0,width:360,height:780},{x:0,y:0,width:390,height:780},{x:12,y:100,width:360,height:250}]){
    for(const x of [view.x-100,view.x+view.width+100])for(const y of [view.y-100,view.y+view.height+100]){
      const box=containWarpBox({x,y,width:88,height:88},view);contained(box,view);
      for(const direction of [-22,22])contained(portalGate(box,view,direction),view);
    }
  }
});
test('full-screen panel fallback stays in the safe header area at 360/390px',()=>{
  for(const width of [360,390]){
    const view={x:0,y:0,width,height:780},panel={x:8,y:8,width:width-16,height:764};
    const box=portalDockBox(panel,view,64);contained(box,view);assert.equal(box.y,8);assert.ok(box.x+box.width<panel.x+panel.width-80);
  }
});
