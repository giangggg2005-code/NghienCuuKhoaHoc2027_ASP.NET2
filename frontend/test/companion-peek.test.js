import assert from "node:assert/strict";
import { test } from "node:test";
import { peekPose, studyMode, chooseStudyVariant, hasQuestionDraft } from "../src/features/ai-interview/companion-peek.ts";

const pose = (extra={}) => peekPose({time:2,motion:true,hovering:false,sleeping:false,aiState:"idle",noticeAge:10,reacting:false,...extra});
test("real processing/errors take priority over attention, sleep and celebrations", () => {
  assert.equal(pose({aiState:"processing",hovering:true,sleeping:true,reacting:true}).state,"thinking");
  assert.equal(pose({aiState:"error",reacting:true,noticeAge:0}).state,"alert");
  assert.equal(pose({aiState:"complete",sleeping:true}).state,"happy");
  assert.equal(pose({sleeping:true}).state,"sleepy");
  assert.equal(pose({hovering:true}).state,"curious");
  assert.equal(pose({noticeAge:.5}).state,"wave");
  assert.equal(pose().state,"idle");
});
test("reduced motion and pinned mode keep every expression completely static", () => {
  for (const aiState of ["idle","processing","warning","error","complete"]) {
    const a=pose({motion:false,time:0,aiState}),b=pose({motion:false,time:100,aiState});
    assert.deepEqual(a,b);assert.equal(a.x,0);assert.equal(a.y,0);assert.equal(a.tilt,0);
  }
});
test("curious/sleepy head offsets remain bounded", () => {
  assert.ok(pose({hovering:true}).x < pose().x);
  assert.ok(pose({sleeping:true}).x > 0);
  for(let t=0;t<20;t+=.05){const p=pose({time:t});assert.ok(Math.abs(p.x)<=5&&Math.abs(p.y)<=2&&Math.abs(p.tilt)<=4);}
});
test("study props follow real composition/processing and yield to errors and completed replies", () => {
  for (const variant of ["book", "hologram"]) {
    assert.equal(studyMode("idle",false,variant),"none");
    assert.equal(studyMode("idle",true,variant),variant);
    assert.equal(studyMode("processing",false,variant),variant);
    for (const state of ["error","warning","complete"]) assert.equal(studyMode(state,true,variant),"none");
  }
  assert.equal(pose({sleeping:true,hovering:true}).state,"sleepy");
});
test("a focused question remains readable after long pauses, while empty or abandoned drafts stop", () => {
  assert.equal(hasQuestionDraft("Câu hỏi đang soạn",true,60000),true);
  assert.equal(hasQuestionDraft("  ",true,0),false);
  assert.equal(hasQuestionDraft("Câu hỏi",false,200),true);
  assert.equal(hasQuestionDraft("Câu hỏi",false,1800),false);
  assert.equal(hasQuestionDraft("Câu hỏi",false,Infinity),false);
});
test("study selection recognizes Vietnamese questions without switching on every typed letter", () => {
  assert.equal(chooseStudyVariant("Đọc báo cáo", "hologram"),"book");
  assert.equal(chooseStudyVariant("Phân tích biểu đồ tiến độ", "book"),"hologram");
  assert.equal(chooseStudyVariant("Màn hình 3D tương lai", "book"),"hologram");
  assert.equal(chooseStudyVariant("Giúp tôi", "book",true),"book");
  assert.equal(chooseStudyVariant("Giúp tôi với", "hologram"),"hologram");
});
test("the magical book is deterministic and document questions do not silently become a screen", () => {
  assert.equal(chooseStudyVariant("", "hologram", true), "book");
  assert.equal(chooseStudyVariant("Phân tích nội dung báo cáo", "hologram"), "book");
  assert.equal(chooseStudyVariant("Đọc sách ma thuật", "hologram"), "book");
  assert.equal(chooseStudyVariant("Xem báo cáo trên màn hình 3D", "book"), "hologram");
});
