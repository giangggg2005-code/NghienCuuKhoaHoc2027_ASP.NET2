import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FOX_HEAD, CHIBI_PERCH_HEAD, PERCH_CONTACT, perchArtworkPlacement, perchTranslation, snapMascotCoordinate } from '../src/features/ai-interview/mascot-rig.ts';
import { portalGate } from '../src/features/ai-interview/portal-warp-geometry.ts';

test('crossed hands touch the chat top at every supported size and pixel ratio',()=>{
  for(const size of [44,64,72,88])for(const ratio of [1,1.25,1.5,2,3]){
    const point={x:snapMascotCoordinate(314.37,ratio),y:snapMascotCoordinate(205.19,ratio)};
    const contact={x:point.x+size/2,y:276.5};
    const offset=perchTranslation(point,contact,size,'top'),anchor=PERCH_CONTACT.top;
    assert.ok(Math.abs(point.x+offset.x+size*anchor.x/128-contact.x)<1e-9);
    assert.ok(Math.abs(point.y+offset.y+size*anchor.y/128-contact.y)<1e-9);
    assert.ok(Math.abs(point.x*ratio-Math.round(point.x*ratio))<1e-9);
  }
});
test('native upper body keeps the neck and jacket below the chin when aligning each expression',()=>{
  for(const pose of ['idle','thinking','happy','alert']){
    const source=FOX_HEAD[pose],p=perchArtworkPlacement(pose);
    assert.equal(source.x+p.x,CHIBI_PERCH_HEAD.x);
    assert.equal(source.chin+p.y,CHIBI_PERCH_HEAD.chin);
    assert.ok(p.cropBottom-source.chin>=20);
    assert.ok(p.cropBottom+p.y<PERCH_CONTACT.top.y);
  }
});
test('oval aperture preserves its aspect ratio and safe bounds including keyboard offsets',()=>{
  for(const view of [{x:0,y:0,width:1440,height:900},{x:0,y:0,width:360,height:780},{x:12,y:140,width:390,height:220}]){
    for(const x of [-80,view.width/2,view.width+80])for(const y of [-80,view.height/2,view.height+80]){
      const gate=portalGate({x,y,width:72,height:72},view,16);
      assert.ok(Math.abs(gate.width/gate.height-.8)<1e-9);
      assert.ok(gate.x>=view.x+8&&gate.y>=view.y+8);
      assert.ok(gate.x+gate.width<=view.x+view.width-8+.001&&gate.y+gate.height<=view.y+view.height-8+.001);
    }
  }
});
