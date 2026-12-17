// Explainable, no-API matching for explicitly shared Intent Cards.
// Scores are relevance hints, not identity, trust, or skill verification.
"use strict";

const STOP_WORDS = new Set([
  "ina", "son", "nake", "na", "ne", "ni", "zan", "in", "da", "don", "domin",
  "mai", "wata", "wani", "the", "and", "for", "with", "want", "to", "my", "i",
  "a", "an", "of", "is", "need", "help", "can"
]);

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Small, curated bilingual vocabulary. These are relevance synonyms, not
// a claim that two people have equivalent qualifications or expertise.
const SYNONYM_GROUPS = [
  ["programming", "programmer", "coding", "code", "kodin", "shirye", "shiryen"],
  ["website", "websites", "webpage", "webpages", "shafin", "shafuka"],
  ["design", "designer", "zane", "tsara"],
  ["teach", "teacher", "teaching", "koyar", "koyarwa", "malami"],
  ["learn", "learning", "koyo", "koyon"],
  ["business", "kasuwanci", "harkokin-kasuwanci"],
  ["marketing", "talla", "tallace-tallace"],
  ["video", "videos", "bidiyo"],
  ["photography", "photographer", "hoto", "hotuna"],
  ["writing", "writer", "rubutu", "marubuci"],
  ["english", "turanci"],
  ["translation", "translate", "fassara", "fassara"],
  ["mobile", "phone", "waya", "wayar"],
  ["android", "android"],
  ["agriculture", "farming", "noma", "manomi"]
];
const SYNONYM_LOOKUP = new Map();
for (const group of SYNONYM_GROUPS) {
  const canonical = group[0];
  for (const term of group) SYNONYM_LOOKUP.set(normalize(term), canonical);
}

function tokens(value) {
  const text = normalize(value);
  const words = text.split(" ").filter(word => word.length >= 3 && !STOP_WORDS.has(word));
  const result = new Set(words.map(word => SYNONYM_LOOKUP.get(word) || word));

  // Hausa expressions are often written as two-word phrases. Normalize only
  // well-known phrases so unrelated words do not gain broad semantic matches.
  const phrases = [
    [/\bshirin kwamfuta\b/g, "programming"],
    [/\bgina shafi\b/g, "website"],
    [/\bgyaran hoto\b/g, "design"],
    [/\bkoyon turanci\b/g, "english"],
    [/\bkasuwanci\b/g, "business"],
    [/\btallace tallace\b/g, "marketing"],
    [/\bweb development\b/g, "web_development"],
    [/\bci gaban yanar gizo\b/g, "web_development"],
    [/\bgina shafin yanar gizo\b/g, "web_development"],
    [/\bgraphic design\b/g, "graphic_design"],
    [/\bzane mai hoto\b/g, "graphic_design"],
    [/\bvideo editing\b/g, "video_editing"],
    [/\bgyaran bidiyo\b/g, "video_editing"],
    [/\bgyara bidiyo\b/g, "video_editing"],
    [/\bsocial media\b/g, "social_media"],
    [/\bshafukan sada zumunta\b/g, "social_media"],
    [/\bkafofin sada zumunta\b/g, "social_media"],
    [/\bcomputer repair\b/g, "computer_repair"],
    [/\bgyaran kwamfuta\b/g, "computer_repair"],
    [/\bgyara kwamfuta\b/g, "computer_repair"],
    [/\bdata analysis\b/g, "data_analysis"],
    [/\bbinciken bayanai\b/g, "data_analysis"],
    [/\bdigital marketing\b/g, "digital_marketing"],
    [/\btalla ta yanar gizo\b/g, "digital_marketing"],
    [/\bartificial intelligence\b/g, "artificial_intelligence"],
    [/\bbasirar wucin gadi\b/g, "artificial_intelligence"],
    [/\bcybersecurity\b/g, "cybersecurity"],
    [/\btsaron yanar gizo\b/g, "cybersecurity"]
  ];
  for (const [pattern, canonical] of phrases) {
    if (pattern.test(text)) result.add(canonical);
  }
  return result;
}

function overlapScore(left, right) {
  const a = tokens(left);
  const b = tokens(right);
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const word of a) if (b.has(word)) shared++;
  return Math.round((shared / Math.max(a.size, b.size)) * 100);
}

function scoreIntentMatch(viewer, candidate) {
  if (!viewer || !candidate) return { score: 0, reasons: [] };
  const reasons = [];
  let score = 0;

  const offerToNeed = overlapScore(candidate.offer, viewer.need);
  const needToOffer = overlapScore(viewer.offer, candidate.need);
  const intentFit = Math.max(offerToNeed, needToOffer);
  if (intentFit > 0) {
    score += Math.round(intentFit * 0.55);
    reasons.push(offerToNeed >= needToOffer
      ? "Their offer overlaps with what you need."
      : "What you offer overlaps with what they need.");
  }

  if (viewer.category && candidate.category && viewer.category === candidate.category) {
    score += 20;
    reasons.push("You share the same topic category.");
  }

  if (viewer.collaborationMode && candidate.collaborationMode &&
      viewer.collaborationMode === candidate.collaborationMode) {
    score += 10;
    reasons.push("You prefer the same collaboration style.");
  }

  const viewerLanguages = new Set((viewer.languages || []).map(normalize).filter(Boolean));
  const sharedLanguage = (candidate.languages || []).some(language => viewerLanguages.has(normalize(language)));
  if (sharedLanguage) {
    score += 10;
    reasons.push("You have at least one language in common.");
  }

  return { score: Math.min(100, score), reasons };
}

function rankIntentCandidates(viewer, candidates, options = {}) {
  const blocked = new Set((options.blockedUserIds || []).map(String));
  const viewerId = String(options.viewerId || viewer?.owner || "");
  const now = options.now ? new Date(options.now) : new Date();
  const allowedVisibility = new Set(options.allowedVisibility || ["public"]);

  return (Array.isArray(candidates) ? candidates : [])
    .filter(candidate => {
      const ownerId = String(candidate.owner || "");
      if (!ownerId || ownerId === viewerId || blocked.has(ownerId)) return false;
      if (candidate.status && candidate.status !== "active") return false;
      if (candidate.visibility && !allowedVisibility.has(candidate.visibility)) return false;
      if (candidate.expiresAt && new Date(candidate.expiresAt) <= now) return false;
      return true;
    })
    .map(candidate => ({ candidate, ...scoreIntentMatch(viewer, candidate) }))
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || String(a.candidate._id || "").localeCompare(String(b.candidate._id || "")));
}

module.exports = { normalize, tokens, overlapScore, scoreIntentMatch, rankIntentCandidates };
