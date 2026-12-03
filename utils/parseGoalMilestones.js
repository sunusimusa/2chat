"use strict";

// Extract explicitly labelled milestone lists from goal descriptions.
function parseGoalMilestones(description) {
  const text = String(description || "");
  const label = /\\bmilestones?\\s*:/i.exec(text);
  if (!label) return [];
  const list = text.slice(label.index + label[0].length).trim();
  const marker = /(?:^|\\s)(\\d{1,2})[.)]\\s+/g;
  const matches = [];
  let match;
  while ((match = marker.exec(list)) && matches.length < 30) {
    matches.push({ start: marker.lastIndex, markerStart: match.index });
  }
  if (!matches.length) return [];
  return matches.map((item, index) => {
    const end = index + 1 < matches.length ? matches[index + 1].markerStart : list.length;
    const title = list.slice(item.start, end).trim().replace(/[;,]+$/, "").trim();
    return title.length >= 2 ? { title: title.slice(0, 120), description: "" } : null;
  }).filter(Boolean);
}

module.exports = { parseGoalMilestones };
