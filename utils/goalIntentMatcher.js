// Lightweight bilingual intent matching for Hausa and English goal text.
// Deterministic keyword/synonym matching; no external AI service is called.
const CATEGORY_TERMS = {
  learn_skill: ["learn", "learning", "skill", "coding", "programming", "web development", "html", "css", "javascript", "koyo", "koyon", "koyi", "fasaha", "ilimi", "karatu", "website", "app", "software"],
  grow_business: ["business", "sell", "selling", "marketing", "customers", "shop", "store", "kasuwanci", "sana'a", "sana", "tallace", "haja", "kudi", "riba", "fara kasuwanci"],
  learn_english: ["english", "turanci", "ingilishi", "grammar", "vocabulary", "speaking", "pronunciation", "language"],
  become_creator: ["creator", "content", "video", "shorts", "youtube", "tiktok", "editing", "bidiyo", "kirkira", "mai kirkira"],
  fitness: ["fitness", "workout", "exercise", "health", "weight", "healthy", "motsa jiki", "lafiya", "rage kiba", "karfin jiki"],
  career: ["career", "job", "work", "employment", "resume", "cv", "interview", "aiki", "samu aiki", "hanyar aiki"],
  personal_growth: ["personal growth", "confidence", "habit", "discipline", "mindset", "self improvement", "halayya", "karfin gwiwa", "inganta kaina"]
};
const STOP_WORDS = new Set(["ina", "son", "nake", "na", "ne", "ni", "zan", "in", "da", "don", "domin", "mai", "wata", "wani", "the", "and", "for", "with", "want", "to", "my", "i", "a", "an", "of", "is", "learn", "koyon"]);
function normalizeIntentText(value) {
  return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}
function detectGoalLanguage(value) {
  const text = normalizeIntentText(value);
  const hausaMarkers = ["ina son", "koyon", "koyi", "kasuwanci", "sana", "turanci", "ingilishi", "motsa jiki", "lafiya", "samu aiki", "na so", "burina", "ina bukatar"];
  return hausaMarkers.some(marker => text.includes(marker)) ? "ha" : "en";
}
function buildGoalSearchTerms(value, category) {
  const text = normalizeIntentText(value);
  const terms = new Set();
  for (const word of text.split(" ")) {
    if (word.length >= 3 && !STOP_WORDS.has(word)) terms.add(word);
  }
  const matchedCategories = Object.entries(CATEGORY_TERMS)
    .filter(([, values]) => values.some(term => text.includes(normalizeIntentText(term))))
    .map(([key]) => key);
  const selectedCategories = matchedCategories.length ? matchedCategories : (CATEGORY_TERMS[category] ? [category] : []);
  for (const key of selectedCategories) {
    for (const term of CATEGORY_TERMS[key]) {
      const normalized = normalizeIntentText(term);
      if (normalized.length >= 3) terms.add(normalized);
    }
  }
  return [...terms].slice(0, 40);
}
module.exports = { normalizeIntentText, detectGoalLanguage, buildGoalSearchTerms };
