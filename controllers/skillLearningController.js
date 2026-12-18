const mongoose = require("mongoose");
const UserSkillProgress = require("../models/UserSkillProgress");
const skillCatalog = require("../config/skillCatalog");

const byId = new Map(skillCatalog.map(skill => [skill.id, skill]));
const fail = (res, status, message) => res.status(status).json({ success: false, message });
const idValid = id => mongoose.Types.ObjectId.isValid(id);

function publicSkill(skill) {
  return {
    id: skill.id, title: skill.title, category: skill.category, level: skill.level,
    duration: skill.duration, device: skill.device, summary: skill.summary,
    outcomes: skill.outcomes,
    modules: skill.modules.map(module => ({
      id: module.id, title: module.title,
      lessons: module.lessons.map(({ id, title, objective, resourceUrl }) => ({ id, title, objective, resourceUrl })),
      tasks: module.tasks.map(({ id, title, brief }) => ({ id, title, brief }))
    }))
  };
}
function counts(skill, progress) {
  const lessonIds = skill.modules.flatMap(m => m.lessons.map(x => x.id));
  const taskIds = skill.modules.flatMap(m => m.tasks.map(x => x.id));
  const doneLessons = (progress?.completedLessonIds || []).filter(id => lessonIds.includes(id));
  const doneTasks = (progress?.completedTaskIds || []).filter(id => taskIds.includes(id));
  const total = lessonIds.length + taskIds.length;
  const completed = doneLessons.length + doneTasks.length;
  return { completedLessons: doneLessons.length, totalLessons: lessonIds.length, completedTasks: doneTasks.length, totalTasks: taskIds.length, percent: total ? Math.round(completed / total * 100) : 0 };
}
function serialize(skill, progress) {
  return { ...publicSkill(skill), progress: progress ? {
    id: String(progress._id), status: progress.status,
    completedLessonIds: progress.completedLessonIds,
    completedTaskIds: progress.completedTaskIds,
    startedAt: progress.startedAt, completedAt: progress.completedAt,
    ...counts(skill, progress)
  } : null };
}

exports.listSkills = async (req, res) => {
  try {
    const progress = await UserSkillProgress.find({ userId: req.user._id }).lean();
    const map = new Map(progress.map(item => [item.skillId, item]));
    return res.json({ success: true, skills: skillCatalog.map(skill => {
      const item = map.get(skill.id);
      return { id: skill.id, title: skill.title, category: skill.category, level: skill.level, duration: skill.duration, device: skill.device, summary: skill.summary, outcomes: skill.outcomes, progress: item ? { status: item.status, ...counts(skill, item) } : null };
    }) });
  } catch (error) {
    console.error("SKILL CATALOG ERROR:", error.message);
    return fail(res, 500, "Unable to load the skill catalogue.");
  }
};

exports.getSkill = async (req, res) => {
  const skill = byId.get(req.params.skillId);
  if (!skill) return fail(res, 404, "Skill path not found.");
  try {
    const progress = await UserSkillProgress.findOne({ userId: req.user._id, skillId: skill.id }).lean();
    return res.json({ success: true, skill: serialize(skill, progress) });
  } catch (error) {
    console.error("SKILL DETAIL ERROR:", error.message);
    return fail(res, 500, "Unable to load this learning path.");
  }
};

exports.startSkill = async (req, res) => {
  const skill = byId.get(req.params.skillId);
  if (!skill) return fail(res, 404, "Skill path not found.");
  try {
    let progress = await UserSkillProgress.findOne({ userId: req.user._id, skillId: skill.id });
    if (!progress) {
      try {
        progress = await UserSkillProgress.create({ userId: req.user._id, skillId: skill.id });
      } catch (error) {
        if (error.code !== 11000) throw error;
        progress = await UserSkillProgress.findOne({ userId: req.user._id, skillId: skill.id });
      }
    } else if (progress.status === "paused") {
      progress.status = "active";
      await progress.save();
    }
    return res.status(201).json({ success: true, skill: serialize(skill, progress) });
  } catch (error) {
    console.error("START SKILL ERROR:", error.message);
    return fail(res, 500, "Unable to start this learning path.");
  }
};

exports.updateProgress = async (req, res) => {
  if (!idValid(req.params.progressId)) return fail(res, 400, "Invalid progress ID.");
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) return fail(res, 400, "Invalid request body.");
  const allowed = new Set(["completedLessonIds", "completedTaskIds", "status"]);
  if (Object.keys(req.body).some(key => !allowed.has(key))) return fail(res, 400, "Unsupported progress field.");
  try {
    const progress = await UserSkillProgress.findOne({ _id: req.params.progressId, userId: req.user._id });
    if (!progress) return fail(res, 404, "Learning progress not found.");
    const skill = byId.get(progress.skillId);
    if (!skill) return fail(res, 404, "Skill path is no longer available.");
    const validLessons = new Set(skill.modules.flatMap(m => m.lessons.map(x => x.id)));
    const validTasks = new Set(skill.modules.flatMap(m => m.tasks.map(x => x.id)));
    for (const [field, valid] of [["completedLessonIds", validLessons], ["completedTaskIds", validTasks]]) {
      if (!Object.prototype.hasOwnProperty.call(req.body, field)) continue;
      const values = req.body[field];
      if (!Array.isArray(values) || values.length > valid.size || values.some(id => typeof id !== "string" || !valid.has(id))) {
        return fail(res, 400, "Invalid " + field + ".");
      }
      progress[field] = [...new Set(values)];
    }
    if (Object.prototype.hasOwnProperty.call(req.body, "status")) {
      if (!["active", "paused", "completed"].includes(req.body.status)) return fail(res, 400, "Invalid learning status.");
      if (req.body.status === "completed") {
        const allLessons = [...validLessons];
        const allTasks = [...validTasks];
        const lessons = new Set(progress.completedLessonIds);
        const tasks = new Set(progress.completedTaskIds);
        if (!allLessons.every(id => lessons.has(id)) || !allTasks.every(id => tasks.has(id))) {
          return fail(res, 409, "Complete every lesson and practice task before finishing this path.");
        }
        progress.completedAt = progress.completedAt || new Date();
      } else {
        progress.completedAt = null;
      }
      progress.status = req.body.status;
    } else if (progress.status === "completed") {
      progress.status = "active";
      progress.completedAt = null;
    }
    await progress.save();
    return res.json({ success: true, skill: serialize(skill, progress) });
  } catch (error) {
    console.error("UPDATE SKILL PROGRESS ERROR:", error.message);
    return fail(res, 500, "Unable to save your learning progress.");
  }
};

exports.listMyProgress = async (req, res) => {
  try {
    const items = await UserSkillProgress.find({ userId: req.user._id }).sort({ updatedAt: -1 }).lean();
    return res.json({ success: true, progress: items.map(item => {
      const skill = byId.get(item.skillId);
      return skill ? { ...serialize(skill, item), progress: serialize(skill, item).progress } : null;
    }).filter(Boolean) });
  } catch (error) {
    console.error("MY SKILL PROGRESS ERROR:", error.message);
    return fail(res, 500, "Unable to load your learning progress.");
  }
};

exports._test = { publicSkill, counts, serialize, skillCatalog };
