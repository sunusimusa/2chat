// Lightweight bilingual intent matching for Hausa and English goal text.
// This is deterministic matching (not an LLM); it safely expands common goal phrases.
const CATEGORY_TERMS = {
  learn_skill: ["learn", "learning", "skill", "coding", "programming", "web development", "html", "css", "javascript", "koyo", "koyon", "koyi", "fasaha", "ilimi", "karatu", "website", "app", "software"],
  grow_business: ["business", "businesses", "sell", "selling", "marketing", "customers", "shop", "store", "kasuwanci", "sana'a", "sana", "tallace", "haja", "kudi", "riba"],
  learn_english: ["english", "turanci", "grammar", "vocabulary", "speaking", "pronunciation", "language"],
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
  const hausaMarkers = ["ina son", "koyon", "koyi", "kasuwanci", "turanci", "motsa jiki", "lafiya", "samu aiki", "na so", "burina", "ina bukatar", "ina bukatar"];
  return hausaMarkers.some(marker => text.includes(marker)) ? "ha" : "en";
}
function buildGoalSearchTerms(value, category) {
  const text = normalizeIntentText(value);
  const terms = new Set();
  for (const word of text.split(" ")) {
    if (word.length >= 3 && !STOP_WORDS.has(word)) terms.add(word);
  }
  for (const [key, values] of Object.entries(CATEGORY_TERMS)) {
    if (key === category || values.some(term => text.includes(normalizeIntentText(term)))) {
      for (const term of values) {
        const normalized = normalizeIntentText(term);
        if (normalized.length >= 3) terms.add(normalized);
      }
    }
  }
  // Intent words in Hausa often appear with an object phrase; retain the category
  // vocabulary so English-language content can still be found for Hausa goals.
  return [...terms].slice(0, 28);
}
module.exports = { normalizeIntentText, detectGoalLanguage, buildGoalSearchTerms };
