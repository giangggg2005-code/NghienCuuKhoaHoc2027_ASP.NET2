import assert from "node:assert/strict";
import { test } from "node:test";
import {
  courseFlowGroups,
  courseProjectState,
} from "../src/workspace/course-flow-utils.ts";
test("a course workflow keeps unelected groups and unapproved topics out of projects", () => {
  const base = {
    id: "g",
    name: "G",
    status: "Draft",
    electedAt: null,
    topicName: null,
    topicStatus: null,
    taskCount: 0,
    completedTasks: 0,
  };
  const official = {
    ...base,
    id: "o",
    status: "Active",
    electedAt: "2026-11-26",
  };
  const approved = {
    ...official,
    id: "a",
    topicStatus: "Approved",
    topicName: "Giải pháp",
  };
  const groups = [base, official, approved];
  assert.equal(courseFlowGroups(groups, "groups").length, 3);
  assert.deepEqual(
    courseFlowGroups(groups, "approvals").map((g) => g.id),
    ["o", "a"],
  );
  assert.deepEqual(
    courseFlowGroups(groups, "projects").map((g) => g.id),
    ["a"],
  );
  assert.equal(courseProjectState(approved, true), "Chuẩn bị triển khai");
  assert.equal(
    courseProjectState({ ...approved, taskCount: 2, completedTasks: 1 }, true),
    "Đang triển khai",
  );
  assert.equal(
    courseProjectState({ ...approved, taskCount: 2, completedTasks: 2 }, true),
    "Đã hoàn thành các nhiệm vụ hiện có",
  );
  assert.equal(
    courseProjectState(approved, false),
    "Chỉ đọc theo lớp học phần",
  );
  assert.equal(
    courseProjectState({ ...approved, status: "Archived" }, false),
    "Hồ sơ lưu trữ",
  );
});
