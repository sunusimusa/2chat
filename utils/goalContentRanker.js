const { normalizeIntentText } = require("./goalIntentMatcher");

function scoreGoalContent(item, terms, category) {
  const text = normalizeIntentText([
    item.text || item.caption || "",
    Array.isArray(item.hashtags) ? item.hashtags.join(" ") : "",
    item.category || ""
  ].join(" "));
  const uniqueTerms = [...new Set((terms || []).map(normalizeIntentText).filter(term => term.length >= 3))];
  let score = 0;
  const matchedTerms = [];
  for (const term of uniqueTerms) {
    if (text.includes(term)) {
      score += term.includes(" ") ? 4 : 2;
      matchedTerms.push(term);
    }
  }
  if (category && item.category && String(item.category).toLowerCase() === String(category).toLowerCase()) {
    score += 3;
  }
  return { score, matchedTerms: matchedTerms.slice(0, 5) };
}

function rankGoalContent(items, terms, category) {
  return (items || []).map(item => {
    const relevance = scoreGoalContent(item, terms, category);
    return { ...item, relevanceScore: relevance.score, matchedTerms: relevance.matchedTerms };
  }).sort((a, b) => {
    if (b.relevanceScore !== a.relevanceScore) return b.relevanceScore - a.relevanceScore;
    return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
  });
}

module.exports = { scoreGoalContent, rankGoalContent };
