import assert from 'node:assert/strict';
import { test } from 'node:test';
import { claimCompanionGreeting, companionGreeting, companionRouteHint, COMPANION_GREETING_MS, COMPANION_SLEEP_MS } from '../src/features/ai-interview/companion-context.ts';

test('greeting respects every local-hour boundary including midnight',()=>{
  for(const [hour,word] of [[0,'đã khuya'],[4,'đã khuya'],[5,'buổi sáng'],[11,'buổi sáng'],[12,'buổi chiều'],[17,'buổi chiều'],[18,'buổi tối'],[21,'buổi tối'],[22,'đã khuya'],[23,'đã khuya']]){
    const greeting=companionGreeting('Nguyễn An','student',hour);
    assert.ok(greeting.title.includes(word));assert.ok(greeting.title.includes('Nguyễn An'));
  }
  assert.equal(COMPANION_GREETING_MS,5000);assert.equal(COMPANION_SLEEP_MS,180000);
});
test('all four roles have distinct wording, including late-night care without assumed tasks',()=>{
  const roles=['student','lecturer','expert','admin'];
  assert.equal(new Set(roles.map(r=>companionGreeting('An',r,9).text)).size,4);
  for(const role of roles){const night=companionGreeting('An',role,23);assert.ok(night.text.includes('nghỉ ngơi'));assert.ok(night.text.startsWith(companionGreeting('An',role,9).text));}
  assert.ok(companionGreeting('   ','student',9).title.includes('bạn'));
});
test('greeting survives refresh and role changes, isolates accounts, and resets for the next login',()=>{
  const values=new Map();const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
  assert.equal(claimCompanionGreeting('a',storage),true);
  assert.equal(claimCompanionGreeting('a',storage),false);
  assert.equal(claimCompanionGreeting('b',storage),true);
  values.delete('pd.ai.greeted.a');
  assert.equal(claimCompanionGreeting('a',storage),true);
  assert.deepEqual([...values.keys()].sort(),['pd.ai.greeted.a','pd.ai.greeted.b']);
});
test('context hints follow main workspace sections without inventing state or deadlines',()=>{
  for(const [path,word]of [['/lam-viec/nhiem-vu','lịch'],['/lam-viec/ho-so-du-an','phiên bản'],['/lam-viec/de-tai','đề tài'],['/lam-viec/nhom','thành viên'],['/lam-viec/tai-khoan','vai trò']])assert.ok(companionRouteHint(path).includes(word));
  assert.ok(companionRouteHint('/lam-viec').includes('ba lần'));
  assert.equal(companionRouteHint('/lam-viec?tim=de-tai'),companionRouteHint('/lam-viec'));
});
