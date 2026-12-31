import assert from "node:assert/strict";
import { test } from "node:test";
import { postLoginRole } from "../src/features/auth/transition/post-login-role.ts";

test("post-login welcome follows each authenticated role and its login portal", () => {
  for(const role of ["student","lecturer","expert","admin"]){
    assert.equal(postLoginRole([role],role==="admin"?"admin":"user",null),role);
  }
});
test("a multi-role account uses the same permitted return target as login routing", () => {
  assert.equal(postLoginRole(["admin","student","lecturer"],"user","/project-design/giang-vien/tong-quan"),"lecturer");
  assert.equal(postLoginRole(["admin","student","lecturer"],"admin","/project-design/quan-tri-vien/tong-quan"),"admin");
  assert.equal(postLoginRole(["admin","expert"],"user",null),"expert");
});
test("the welcome never presents a forged or cross-portal role", () => {
  for(const target of ["https://example.invalid/","//example.invalid/","/project-design/quan-tri-vien/tong-quan","/project-design/cong-khai/dang-nhap-quan-tri"]){
    assert.equal(postLoginRole(["student"],"user",target),"student");
  }
  assert.equal(postLoginRole(["student","admin"],"user","/project-design/quan-tri-vien/tong-quan"),"student");
  assert.equal(postLoginRole(["admin","lecturer"],"admin","/project-design/giang-vien/tong-quan"),"admin");
});
test("an account outside its portal cannot start a welcome for another role", () => {
  assert.equal(postLoginRole(["student"],"admin",null),null);
  assert.equal(postLoginRole(["admin"],"user",null),null);
  assert.equal(postLoginRole([],"user",null),null);
});
