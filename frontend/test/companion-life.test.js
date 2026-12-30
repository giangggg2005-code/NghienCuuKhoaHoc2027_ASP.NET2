import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshLife, rewardLife, readLife, lifeLevel } from '../src/features/ai-interview/companion-life.ts';
test('daily XP is once per local day, independent of refresh or role',()=>{
 const a=rewardLife(freshLife(),'visit','day1',1000,'2026-12-30');assert.equal(a.xp,10);
 const b=readLife(JSON.stringify(a));assert.equal(rewardLife(b,'visit','different-id',2000,'2026-12-30'),b);
 assert.equal(rewardLife(b,'visit','day2',3000,'2026-12-31').xp,20);
});
test('only unique completed events earn their configured XP and headpat cooldown survives reload',()=>{
 let a=rewardLife(freshLife(),'message','msg1',1000,'x');assert.equal(a.xp,5);
 assert.equal(rewardLife(a,'message','msg1',1001,'x'),a);
 a=rewardLife(a,'save','save1',1500,'x');a=rewardLife(a,'headpat','pat1',2000,'x');assert.equal(a.xp,17);
 const b=readLife(JSON.stringify(a));assert.equal(rewardLife(b,'headpat','pat2',6999,'x'),b);
 assert.equal(rewardLife(b,'headpat','pat3',7000,'x').xp,19);
});
test('levels use exact boundaries; broken or untrusted storage stays bounded and sound defaults off',()=>{
 assert.deepEqual([0,49,50,149,150,1000].map(lifeLevel),[1,1,2,2,3,3]);
 assert.equal(readLife('broken').sound,false);assert.equal(readLife('{"xp":-40,"energy":"invalid"}').xp,0);
 assert.equal(readLife('{"xp":1e20,"sound":"yes"}').xp,1000000);assert.equal(readLife('{"sound":"yes"}').sound,false);
});
