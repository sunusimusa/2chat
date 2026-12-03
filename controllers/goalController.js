const mongoose = require("mongoose");
const Goal = require("../models/Goal");
const GoalMilestone = require("../models/GoalMilestone");
const { parseGoalMilestones } = require("../utils/parseGoalMilestones");

const CATEGORIES = new Set([
  "learn_skill", "grow_business", "learn_english", "become_creator",
  "fitness", "career", "personal_growth", "other"
]);

function fail(res, status, message) {
  return res.status(status).json({ success: false, message });
}

function validObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

exports.listMyGoals = async (req, res) => {
  try {
    const goals = await Goal.find({ owner: req.user._id })
      .sort({ status: 1, updatedAt: -1 })
      .lean();

    const ids = goals.map(goal => goal._id);
    // Fetch existing steps once. This avoids one count query per goal and lets us
    // backfill legacy descriptions without changing goals that already have steps.
    const milestones = ids.length
      ? await GoalMilestone.find({ goal: { $in: ids }, owner: req.user._id })
          .sort({ order: 1, createdAt: 1 }).lean()
      : [];
    const goalsWithMilestones = new Set(milestones.map(item => String(item.goal)));

    // Backfill only explicitly labelled milestone lists on legacy goals.
    for (const goal of goals) {
      if (goalsWithMilestones.has(String(goal._id))) continue;
      const extracted = parseGoalMilestones(goal.description);
      for (let index = 0; index < extracted.length; index++) {
        const created = await GoalMilestone.create({
          goal: goal._id, owner: req.user._id,
          title: extracted[index].title,
          description: extracted[index].description,
          order: index
        });
        milestones.push(created.toObject ? created.toObject() : created);
      }
    }

    const byGoal = new Map();
    for (const milestone of milestones) {
      const key = String(milestone.goal);
      if (!byGoal.has(key)) byGoal.set(key, []);
      byGoal.get(key).push(milestone);
    }

    return res.json({
      success: true,
      goals: goals.map(goal => {
        const items = byGoal.get(String(goal._id)) || [];
        const completed = items.filter(item => Boolean(item.completedAt)).length;
        return {
          ...goal,
          milestones: items,
          progress: items.length ? Math.round((completed / items.length) * 100) : 0,
          completedMilestones: completed,
          totalMilestones: items.length
        };
      })
    });
  } catch (error) {
    console.error("GOALS LIST ERROR:", error.message);
    return fail(res, 500, "Unable to load your goals.");
  }
};

exports.createGoal = async (req, res) => {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return fail(res, 400, "Invalid request body.");
    }
    if (typeof req.body.category !== "string" || typeof req.body.title !== "string") {
      return fail(res, 400, "Goal category and title must be text.");
    }
    if (req.body.description !== undefined && typeof req.body.description !== "string") {
      return fail(res, 400, "Goal description must be text.");
    }
    if (req.body.visibility !== undefined && typeof req.body.visibility !== "string") {
      return fail(res, 400, "Goal visibility must be text.");
    }
    const category = req.body.category;
    const title = req.body.title.trim();
    const description = (req.body.description || "").trim();
    const visibility = req.body.visibility || "private";
    if (visibility !== "private") return fail(res, 400, "Goals are private in this initial version.");

    if (!CATEGORIES.has(category)) return fail(res, 400, "Choose a valid goal category.");
    if (title.length < 3 || title.length > 80) return fail(res, 400, "Goal title must be between 3 and 80 characters.");
    if (description.length > 500) return fail(res, 400, "Goal description is too long.");
    if (visibility !== "private") return fail(res, 400, "Goals are private in this initial version.");

    let targetDate = null;
    if (req.body.targetDate) {
      targetDate = new Date(req.body.targetDate);
      if (Number.isNaN(targetDate.getTime())) return fail(res, 400, "Target date is invalid.");
    }

    const goal = await Goal.create({
      owner: req.user._id, category, title, description, visibility, targetDate
    });
    const extractedMilestones = parseGoalMilestones(description);
    for (let index = 0; index < extractedMilestones.length; index++) {
      await GoalMilestone.create({
        goal: goal._id, owner: req.user._id,
        title: extractedMilestones[index].title,
        description: extractedMilestones[index].description,
        order: index
      });
    }

    return res.status(201).json({ success: true, goal });
  } catch (error) {
    console.error("GOAL CREATE ERROR:", error.message);
    return fail(res, 500, "Unable to create this goal.");
  }
};

exports.updateGoal = async (req, res) => {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return fail(res, 400, "Invalid request body.");
    }
    if (!validObjectId(req.params.goalId)) return fail(res, 400, "Invalid goal ID.");

    const goal = await Goal.findOne({ _id: req.params.goalId, owner: req.user._id });
    if (!goal) return fail(res, 404, "Goal not found.");

    const allowed = ["title", "description", "category", "visibility", "targetDate", "status"];
    for (const key of allowed) {
      if (!Object.prototype.hasOwnProperty.call(req.body, key)) continue;
      const value = req.body[key];

      if (key === "title") {
        if (typeof value !== "string") return fail(res, 400, "Goal title must be text.");
        const title = value.trim();
        if (title.length < 3 || title.length > 80) return fail(res, 400, "Goal title must be between 3 and 80 characters.");
        goal.title = title;
      } else if (key === "description") {
        if (typeof value !== "string") return fail(res, 400, "Goal description must be text.");
        const description = value.trim();
        if (description.length > 500) return fail(res, 400, "Goal description is too long.");
        goal.description = description;
      } else if (key === "category") {
        if (typeof value !== "string" || !CATEGORIES.has(value)) return fail(res, 400, "Choose a valid goal category.");
        goal.category = value;
      } else if (key === "visibility") {
        if (typeof value !== "string" || value !== "private") return fail(res, 400, "Goals are private in this initial version.");
        goal.visibility = "private";
      } else if (key === "status") {
        if (typeof value !== "string" || !["active", "paused", "completed", "archived"].includes(value)) return fail(res, 400, "Choose a valid goal status.");
        goal.status = value;
        goal.completedAt = value === "completed" ? new Date() : null;
      } else if (key === "targetDate") {
        if (value === null || value === "") goal.targetDate = null;
        else {
          const date = new Date(value);
          if (Number.isNaN(date.getTime())) return fail(res, 400, "Target date is invalid.");
          goal.targetDate = date;
        }
      }
    }

    await goal.save();
    return res.json({ success: true, goal });
  } catch (error) {
    console.error("GOAL UPDATE ERROR:", error.message);
    return fail(res, 500, "Unable to update this goal.");
  }
};

exports.deleteGoal = async (req, res) => {
  try {
    if (!validObjectId(req.params.goalId)) return fail(res, 400, "Invalid goal ID.");
    const goal = await Goal.findOneAndDelete({ _id: req.params.goalId, owner: req.user._id });
    if (!goal) return fail(res, 404, "Goal not found.");
    await GoalMilestone.deleteMany({ goal: goal._id, owner: req.user._id });
    return res.json({ success: true, message: "Goal deleted." });
  } catch (error) {
    console.error("GOAL DELETE ERROR:", error.message);
    return fail(res, 500, "Unable to delete this goal.");
  }
};

exports.addMilestone = async (req, res) => {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return fail(res, 400, "Invalid request body.");
    }
    if (!validObjectId(req.params.goalId)) return fail(res, 400, "Invalid goal ID.");
    if (typeof req.body.title !== "string") return fail(res, 400, "Milestone title must be text.");
    if (req.body.description !== undefined && typeof req.body.description !== "string") return fail(res, 400, "Milestone description must be text.");
    const title = req.body.title.trim();
    const description = (req.body.description || "").trim();
    if (title.length < 2 || title.length > 120) return fail(res, 400, "Milestone title must be between 2 and 120 characters.");
    if (description.length > 300) return fail(res, 400, "Milestone description is too long.");

    const goal = await Goal.findOne({ _id: req.params.goalId, owner: req.user._id });
    if (!goal) return fail(res, 404, "Goal not found.");
    if (goal.status === "completed" || goal.status === "archived") return fail(res, 409, "You cannot add milestones to a completed or archived goal.");

    const count = await GoalMilestone.countDocuments({ goal: goal._id, owner: req.user._id });
    if (count >= 30) return fail(res, 409, "A goal can have up to 30 milestones.");

    const milestone = await GoalMilestone.create({
      goal: goal._id, owner: req.user._id, title, description, order: count
    });
    return res.status(201).json({ success: true, milestone });
  } catch (error) {
    console.error("GOAL MILESTONE CREATE ERROR:", error.message);
    return fail(res, 500, "Unable to add this milestone.");
  }
};

exports.toggleMilestone = async (req, res) => {
  try {
    if (!validObjectId(req.params.goalId) || !validObjectId(req.params.milestoneId)) return fail(res, 400, "Invalid goal or milestone ID.");
    const goal = await Goal.findOne({ _id: req.params.goalId, owner: req.user._id });
    if (!goal) return fail(res, 404, "Goal not found.");
    if (goal.status === "completed" || goal.status === "archived") return fail(res, 409, "This goal is not editable.");

    const milestone = await GoalMilestone.findOne({
      _id: req.params.milestoneId, goal: goal._id, owner: req.user._id
    });
    if (!milestone) return fail(res, 404, "Milestone not found.");

    milestone.completedAt = milestone.completedAt ? null : new Date();
    await milestone.save();
    return res.json({ success: true, milestone });
  } catch (error) {
    console.error("GOAL MILESTONE UPDATE ERROR:", error.message);
    return fail(res, 500, "Unable to update this milestone.");
  }
};

 
// Discover approved public Posts and Shorts relevant to a member's own goal.
// Goal data remains private; only the authenticated owner's goal is read.
exports.discoverGoalContent = async (req, res) => {
  try {
    const Post = require("../models/Post");
    const ShortVideo = require("../models/ShortVideo");
    const Group = require("../models/Group");
    const User = require("../models/User");
    const { detectGoalLanguage, buildGoalSearchTerms } = require("../utils/goalIntentMatcher");
    const { getGoalActionGuide } = require("../utils/goalActionGuide");
    const { rankGoalContent, scoreGoalContent } = require("../utils/goalContentRanker");
    const { buildGoalCreatorFilter, isFollowingCreator } = require("../utils/goalCreatorPolicy");
    const { isSafePublicGoalGroup } = require("../utils/goalGroupPolicy");
    if (!validObjectId(req.params.goalId)) return fail(res, 400, "Invalid goal ID.");
    const goal = await Goal.findOne({ _id: req.params.goalId, owner: req.user._id });
    if (!goal) return fail(res, 404, "Goal not found.");

    const milestones = await GoalMilestone.find({
      goal: goal._id, owner: req.user._id
    }).sort({ order: 1, createdAt: 1 }).select("title description").lean();

    const intentText = [
      goal.title,
      goal.description,
      ...milestones.flatMap(item => [item.title, item.description || ""])
    ].filter(Boolean).join(" ");
    const language = detectGoalLanguage(intentText);
    const terms = buildGoalSearchTerms(intentText, goal.category);
    const regexes = terms.map(term => new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"));
    const textQuery = regexes.length ? { $or: [
      ...regexes.map(regex => ({ text: regex })),
      ...regexes.map(regex => ({ caption: regex })),
      ...regexes.map(regex => ({ hashtags: regex }))
    ] } : {};

    const [posts, shorts] = await Promise.all([
      Post.find({
        moderationStatus: "approved",
        isRemoved: { $ne: true },
        ...textQuery
      }).select("userId username avatar text image video createdAt").sort({ createdAt: -1 }).limit(8).lean(),
      ShortVideo.find({
        moderationStatus: "approved",
        ...textQuery
      }).select("userId username avatar caption category hashtags video createdAt").sort({ createdAt: -1 }).limit(8).lean()
    ]);

    const postItems = posts.map(item => ({
      id: String(item._id), creatorId: item.userId ? String(item.userId) : "", type: "post", username: item.username || "2Chat user",
      avatar: item.avatar || "", text: item.text || "", image: item.image || "",
      video: item.video || "", createdAt: item.createdAt
    }));
    const shortItems = shorts.map(item => ({
      id: String(item._id), creatorId: item.userId ? String(item.userId) : "", type: "short", username: item.username || "2Chat creator",
      avatar: item.avatar || "", text: item.caption || "", video: item.video || "",
      category: item.category || "general", hashtags: item.hashtags || [],
      createdAt: item.createdAt
    }));

    const rankedResults = rankGoalContent([...postItems, ...shortItems], terms, goal.category).slice(0, 12);
    const creatorScores = new Map();
    for (const item of rankedResults) {
      if (!item.creatorId || item.creatorId === String(req.user._id)) continue;
      const current = creatorScores.get(item.creatorId) || { score: 0 };
      current.score += Number(item.relevanceScore) || 0;
      creatorScores.set(item.creatorId, current);
    }
    const blockedIds = (req.user.blockedUsers || []).map(id => String(id));
    const creatorIds = [...creatorScores.keys()].filter(id => !blockedIds.includes(id));
    let creators = [];
    if (creatorIds.length) {
      const creatorUsers = await User.find(buildGoalCreatorFilter(creatorIds, req.user))
        .select("username avatar bio isCreator creatorBadge");
      creators = creatorUsers.map(user => {
        const match = creatorScores.get(String(user._id)) || { score: 0 };
        return {
          username: user.username,
          avatar: user.avatar || "",
          bio: user.bio || "",
          isCreator: Boolean(user.isCreator),
          creatorBadge: user.isCreator ? (user.creatorBadge || "") : "",
          matchedContentCount: rankedResults.filter(item => item.creatorId === String(user._id)).length,
          relevanceScore: match.score,
          isFollowing: isFollowingCreator(user.username, req.user.following)
        };
      }).sort((a, b) => b.relevanceScore - a.relevanceScore || b.matchedContentCount - a.matchedContentCount).slice(0, 5);
    }

    const publicGroups = await Group.find({ privacy: "public" })
      .sort({ createdAt: -1 }).limit(80)
      .select("name description avatar owner members memberCount privacy").lean();
    const blockedIdsForGroups = (req.user.blockedUsers || []).map(id => String(id));
    const memberNames = [...new Set(publicGroups.flatMap(group => group.members || []))].slice(0, 1500);
    const ownerNames = [...new Set(publicGroups.map(group => group.owner).filter(Boolean))];
    const [blockedUsers, ownersWhoBlockedMe, membersWhoBlockedMe] = await Promise.all([
      blockedIdsForGroups.length ? User.find({ _id: { $in: blockedIdsForGroups } }).select("username").lean() : [],
      ownerNames.length ? User.find({ username: { $in: ownerNames }, blockedUsers: req.user._id }).select("username").lean() : [],
      memberNames.length ? User.find({ username: { $in: memberNames }, blockedUsers: req.user._id }).select("username").lean() : []
    ]);
    const blockedNames = new Set(blockedUsers.map(user => String(user.username).toLowerCase()));
    const ownerBlockNames = new Set(ownersWhoBlockedMe.map(user => String(user.username).toLowerCase()));
    const memberBlockNames = new Set(membersWhoBlockedMe.map(user => String(user.username).toLowerCase()));
    const groups = publicGroups.filter(group =>
      isSafePublicGoalGroup(group, blockedNames, ownerBlockNames, memberBlockNames)
    ).map(group => {
      const relevance = scoreGoalContent({ text: [group.name, group.description].filter(Boolean).join(" ") }, terms, "");
      return {
        id: String(group._id),
        name: group.name,
        description: group.description || "",
        avatar: group.avatar || "",
        owner: group.owner || "",
        memberCount: Number(group.memberCount) || (group.members || []).length,
        isMember: (group.members || []).includes(req.user.username),
        relevanceScore: relevance.score
      };
    }).filter(group => group.relevanceScore > 0)
      .sort((a, b) => b.relevanceScore - a.relevanceScore || b.memberCount - a.memberCount)
      .slice(0, 5);

    return res.json({
      success: true,
      language,
      category: goal.category,
      actionGuide: getGoalActionGuide(goal.category, language),
      searchTerms: terms.slice(0, 12),
      results: rankedResults.map(({ creatorId, ...item }) => item),
      creators,
      groups,
      message: language === "ha"
        ? "Mun fahimci burinka ta hanyar kalmomin Hausa da Turanci. Ga abubuwan da suka dace da shi."
        : "We matched your goal with relevant approved Posts and Shorts."
    });

  } catch (error) {
    console.error("GOAL DISCOVERY ERROR:", error.message);
    return fail(res, 500, "Unable to find content for this goal.");
  }
};


// Save public, approved Posts or Shorts to the signed-in owner's private Goal shelf.
exports.saveGoalResource = async (req, res) => {
  try {
    const GoalResource = require("../models/GoalResource");
    const Post = require("../models/Post");
    const ShortVideo = require("../models/ShortVideo");
    if (!validObjectId(req.params.goalId)) return fail(res, 400, "Invalid goal ID.");
    const { contentType, contentId } = req.body || {};
    const goal = await Goal.findOne({ _id: req.params.goalId, owner: req.user._id });
    if (!goal) return fail(res, 404, "Goal not found.");

    if (contentType === "external") {
      const rawUrl = typeof req.body.url === "string" ? req.body.url.trim() : "";
      let parsed;
      try { parsed = new URL(rawUrl); } catch (_) { return fail(res, 400, "Choose a valid external source URL."); }
      if (parsed.protocol !== "https:" || parsed.username || parsed.password || rawUrl.length > 2048) return fail(res, 400, "Only safe HTTPS source URLs can be saved.");
      const externalUrl = parsed.toString();
      const externalTitle = typeof req.body.title === "string" ? req.body.title.trim().slice(0, 200) : "";
      const externalSnippet = typeof req.body.snippet === "string" ? req.body.snippet.trim().slice(0, 600) : "";
      const externalDomain = parsed.hostname.toLowerCase().slice(0, 253);
      const resource = await GoalResource.findOneAndUpdate(
        { owner: req.user._id, goal: goal._id, contentType: "external", externalUrl },
        { $setOnInsert: { owner: req.user._id, goal: goal._id, contentType: "external", externalUrl, externalTitle, externalSnippet, externalDomain } },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      return res.status(201).json({ success: true, resource, message: "External source saved to your private Goal shelf." });
    }
    if (!["post", "short"].includes(contentType) || !validObjectId(contentId)) return fail(res, 400, "Choose a valid public Post or Short.");
    const contentModel = contentType === "post" ? Post : ShortVideo;
    const contentFilter = contentType === "post" ? { _id: contentId, moderationStatus: "approved", isRemoved: { $ne: true } } : { _id: contentId, moderationStatus: "approved" };
    const content = await contentModel.findOne(contentFilter).select("_id");
    if (!content) return fail(res, 404, "This content is no longer available.");
    const resource = await GoalResource.findOneAndUpdate(
      { owner: req.user._id, goal: goal._id, contentType, contentId },
      { $setOnInsert: { owner: req.user._id, goal: goal._id, contentType, contentId } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return res.status(201).json({ success: true, resource, message: "Saved to your private Goal shelf." });
  } catch (error) {
    console.error("GOAL RESOURCE SAVE ERROR:", error.message);
    return fail(res, 500, "Unable to save this content to your goal.");
  }
};

exports.listGoalResources = async (req, res) => {
  try {
    const GoalResource = require("../models/GoalResource");
    const Post = require("../models/Post");
    const ShortVideo = require("../models/ShortVideo");
    if (!validObjectId(req.params.goalId)) return fail(res, 400, "Invalid goal ID.");
    const goal = await Goal.findOne({ _id: req.params.goalId, owner: req.user._id }).select("_id");
    if (!goal) return fail(res, 404, "Goal not found.");

    const resources = await GoalResource.find({ owner: req.user._id, goal: goal._id })
      .sort({ createdAt: -1 }).lean();
    const postIds = resources.filter(item => item.contentType === "post").map(item => item.contentId);
    const shortIds = resources.filter(item => item.contentType === "short").map(item => item.contentId);
    const [posts, shorts] = await Promise.all([
      postIds.length ? Post.find({ _id: { $in: postIds }, moderationStatus: "approved", isRemoved: { $ne: true } })
        .select("username avatar text image video createdAt").lean() : [],
      shortIds.length ? ShortVideo.find({ _id: { $in: shortIds }, moderationStatus: "approved" })
        .select("username avatar caption video category hashtags createdAt").lean() : []
    ]);
    const postMap = new Map(posts.map(item => [String(item._id), item]));
    const shortMap = new Map(shorts.map(item => [String(item._id), item]));
    const saved = resources.map(resource => {
      if (resource.contentType === "external") return {
        id: String(resource._id), type: "external", username: resource.externalDomain || "Web source",
        text: resource.externalSnippet || "", title: resource.externalTitle || "", url: resource.externalUrl || "",
        domain: resource.externalDomain || "", savedAt: resource.createdAt
      };
      const content = resource.contentType === "post" ? postMap.get(String(resource.contentId)) : shortMap.get(String(resource.contentId));
      if (!content) return null;
      return {
        id: String(resource._id), contentId: String(resource.contentId), type: resource.contentType,
        username: content.username || "2Chat user", avatar: content.avatar || "",
        text: content.text || content.caption || "", image: content.image || "",
        video: content.video || "", category: content.category || "",
        hashtags: content.hashtags || [], savedAt: resource.createdAt
      };
    }).filter(Boolean);
    return res.json({ success: true, resources: saved });
  } catch (error) {
    console.error("GOAL RESOURCE LIST ERROR:", error.message);
    return fail(res, 500, "Unable to load saved goal resources.");
  }
};

exports.deleteGoalResource = async (req, res) => {
  try {
    const GoalResource = require("../models/GoalResource");
    if (!validObjectId(req.params.goalId) || !validObjectId(req.params.resourceId)) {
      return fail(res, 400, "Invalid goal or resource ID.");
    }
    const goal = await Goal.findOne({ _id: req.params.goalId, owner: req.user._id }).select("_id");
    if (!goal) return fail(res, 404, "Goal not found.");
    const resource = await GoalResource.findOneAndDelete({
      _id: req.params.resourceId, owner: req.user._id, goal: goal._id
    });
    if (!resource) return fail(res, 404, "Saved item not found.");
    return res.json({ success: true, message: "Removed from your goal shelf." });
  } catch (error) {
    console.error("GOAL RESOURCE DELETE ERROR:", error.message);
    return fail(res, 500, "Unable to remove this saved item.");
  }
};
