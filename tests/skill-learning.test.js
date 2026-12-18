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
