import assert from 'node:assert/strict';
import { test } from 'node:test';
import { patrolTrack, patrolPoint, insideTrack, flightSample, dragFacing, CINEMATIC_MS } from '../src/features/ai-interview/cinematic-geometry.ts';
const view={x:0,y:0,width:1440,height:900};
test('expanded companion stays in the reserved internal strip on desktop and mobile',()=>{
  for(const width of [360,390,1366,1440]){
    const v={x:0,y:0,width,height:768},p={x:8,y:8,width:width-16,height:752},size=width<600?64:72;
    const track=insideTrack(p,v,size);
    for(let d=0;d<track.length;d+=3){const a=patrolPoint(track,d);
      assert.ok(a.x>=p.x&&a.x+size<=p.x+p.width);
      assert.ok(a.y>=p.y+p.height-92&&a.y+size<=p.y+p.height);
      assert.equal(a.angle,0);
    }
  }
});
test('border patrol visits all four outside edges with a continuous bottom-center anchor',()=>{
  const panel={x:200,y:180,width:600,height:460},size=88,track=patrolTrack(panel,view,size);
  assert.equal(track.points.length,8);const edges=new Set();
  for(let d=0;d<track.length;d+=2){const p=patrolPoint(track,d);edges.add(p.edge);
    assert.ok(p.x>=8&&p.y>=8&&p.x+size<=1440-8&&p.y+size<=900-8);
    const next=patrolPoint(track,d+.01);assert.ok(Math.hypot(next.x-p.x,next.y-p.y)<.04);
    const half=44*(Math.abs(Math.sin(p.angle*Math.PI/180))+Math.abs(Math.cos(p.angle*Math.PI/180))),cx=p.x+44,cy=p.y+44;
    assert.ok(cx+half<=panel.x+8||cx-half>=panel.x+panel.width-8||cy+half<=panel.y+8||cy-half>=panel.y+panel.height-8,'rotated hitbox must stay outside the interactive panel interior');
  }
  assert.equal(edges.size,4);assert.deepEqual(patrolPoint(track,0),patrolPoint(track,track.length));
});
test('mobile, keyboard and full-window panels keep patrol clear of controls and screen edges',()=>{
  for(const width of [360,390])for(const offset of [0,100]){
    const v={x:0,y:offset,width,height:offset?280:780},p={x:8,y:offset+8,width:width-16,height:v.height-16};
    const track=patrolTrack(p,v,64);assert.equal(track.points.length,2);assert.ok(track.inset);
    for(let d=0;d<=track.length;d+=3){const a=patrolPoint(track,d);assert.ok(a.x>=8&&a.y>=offset+8);assert.ok(a.x+64<=width-8);assert.ok(a.y+64<=offset+v.height-8);assert.ok(a.x+64<=p.x+p.width-100);}
  }
});
test('ordinary takeoff precedes jet ignition and every flight ends with jets off at the exact target',()=>{
  const from={x:600,y:700,angle:0,edge:'top'},to={...from,x:450};
  assert.equal(flightSample(from,to,0,8,false).jets,false);
  assert.equal(flightSample(from,to,.12,8,false).jets,false);
  assert.equal(flightSample(from,to,.55,8,false).jets,true);
  const end=flightSample(from,to,1.8,8,false);assert.equal(end.jets,false);assert.equal(end.landed,true);assert.equal(end.x,to.x);assert.equal(end.y,to.y);
  assert.ok(flightSample(from,to,.8,8,true).y>flightSample(from,to,.8,8,false).y);
});
test('a high drag release can brake with jets without overshooting the landing point',()=>{
  const from={x:200,y:100,angle:0,edge:'top'},to={...from,y:700};let y=from.y;
  for(let t=0;t<=1.2;t+=.01){const p=flightSample(from,to,t,8,false,true);assert.ok(p.y>=y-.001&&p.y<=to.y);y=p.y;}
  assert.equal(flightSample(from,to,.6,8,false,true).jets,true);
  assert.equal(flightSample(from,to,2,8,false,true).jets,false);
});
test('drag facing uses the latest direction and ignores sub-two-pixel jitter',()=>{
  assert.equal(dragFacing(-3,1),-1);assert.equal(dragFacing(3,-1),1);assert.equal(dragFacing(1,-1),-1);assert.equal(dragFacing(-1,1),1);
  assert.ok(CINEMATIC_MS>=550&&CINEMATIC_MS<=750);
});
