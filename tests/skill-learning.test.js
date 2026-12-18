"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const controller = require("../controllers/skillLearningController");

test("skill catalogue has unique IDs and valid lesson/task IDs", () => {
 const skills = controller._test.skillCatalog;
 assert.ok(skills.length >= 5);
 assert.equal(new Set(skills.map(x=>x.id)).size, skills.length);
 for (const skill of skills) {
  const lessons=skill.modules.flatMap(m=>m.lessons.map(x=>x.id));
  const tasks=skill.modules.flatMap(m=>m.tasks.map(x=>x.id));
  assert.equal(new Set(lessons).size, lessons.length);
  assert.equal(new Set(tasks).size, tasks.length);
  assert.ok(lessons.length>0 && tasks.length>0);
 }
});

test("progress counts only known lesson and task IDs", () => {
 const skill=controller._test.skillCatalog[0];
 const firstLesson=skill.modules[0].lessons[0].id;
 const firstTask=skill.modules[0].tasks[0].id;
 const result=controller._test.counts(skill,{completedLessonIds:[firstLesson,"unknown"],completedTaskIds:[firstTask]});
 assert.equal(result.completedLessons,1);
 assert.equal(result.completedTasks,1);
 assert.equal(result.percent,Math.round(2/(result.totalLessons+result.totalTasks)*100));
});

test("public skill data contains no private user progress", () => {
 const skill=controller._test.skillCatalog[0];
 const result=controller._test.publicSkill(skill);
 assert.equal(Object.prototype.hasOwnProperty.call(result,"userId"),false);
 assert.ok(result.modules.every(m=>m.lessons.every(l=>!Object.prototype.hasOwnProperty.call(l,"correctAnswer"))));
});


function mockResponse() {
 const res = { statusCode: 200, body: null };
 res.status = code => { res.statusCode = code; return res; };
 res.json = body => { res.body = body; return res; };
 return res;
}

test("progress lookup is scoped to the authenticated user", async () => {
 const Model = require("../models/UserSkillProgress");
 const original = Model.findOne;
 let query;
 Model.findOne = value => { query = value; return { lean: async () => null }; };
 try {
  const res = mockResponse();
  await controller.getSkill({ params: { skillId: "graphic-design" }, user: { _id: "user-A" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(query.userId, "user-A");
  assert.equal(query.skillId, "graphic-design");
 } finally { Model.findOne = original; }
});

test("a user cannot update another user's learning progress", async () => {
 const Model = require("../models/UserSkillProgress");
 const original = Model.findOne;
 let query;
 Model.findOne = async value => { query = value; return null; };
 try {
  const res = mockResponse();
  await controller.updateProgress({
   params: { progressId: "507f1f77bcf86cd799439011" },
   body: { status: "paused" },
   user: { _id: "user-A" }
  }, res);
  assert.equal(res.statusCode, 404);
  assert.equal(query.userId, "user-A");
  assert.equal(query._id, "507f1f77bcf86cd799439011");
 } finally { Model.findOne = original; }
});

test("progress updates reject unsupported fields before database access", async () => {
 const Model = require("../models/UserSkillProgress");
 const original = Model.findOne;
 let calls = 0;
 Model.findOne = async () => { calls += 1; return null; };
 try {
  const unsupported = mockResponse();
  await controller.updateProgress({
   params: { progressId: "507f1f77bcf86cd799439011" },
   body: { points: 500 },
   user: { _id: "user-A" }
  }, unsupported);
  assert.equal(unsupported.statusCode, 400);
  assert.equal(calls, 0);
 } finally { Model.findOne = original; }
});

test("progress counts remain bounded to the selected skill catalogue", () => {
 const skill = controller._test.skillCatalog[0];
 const result = controller._test.counts(skill, {
  completedLessonIds: ["not-a-real-lesson"],
  completedTaskIds: ["not-a-real-task"]
 });
 assert.equal(result.completedLessons, 0);
 assert.equal(result.completedTasks, 0);
 assert.equal(result.percent, 0);
});


test("a learning path cannot be marked complete before every lesson and task is done", async () => {
 const Model = require("../models/UserSkillProgress");
 const original = Model.findOne;
 const progress = {
  _id: "507f1f77bcf86cd799439011",
  userId: "user-A",
  skillId: "graphic-design",
  status: "active",
  completedLessonIds: [],
  completedTaskIds: [],
  save: async () => { throw new Error("Incomplete path must not be saved as complete."); }
 };
 Model.findOne = async () => progress;
 try {
  const res = mockResponse();
  await controller.updateProgress({
   params: { progressId: "507f1f77bcf86cd799439011" },
   body: { status: "completed" },
   user: { _id: "user-A" }
  }, res);
  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /Complete every lesson and practice task/);
 } finally { Model.findOne = original; }
});
