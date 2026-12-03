"use strict";

// Extract explicitly labelled milestone lists from older/free-form goal descriptions.
// Only text after a "Milestones:" label is considered; ordinary numbered prose is untouched.
function parseGoalMilestones(description) {
  const text = String(description || "");
  const label = /\\bmilestones?\\s*:/i.exec(text);
  if (!label) return [];
  const list = text.slice(label.index + label[0].length).trim();
  const marker = /(?:^|\\s)(\\d{1,2})[.)]\\s+/g;
  const matches = [];
  let match;
  while ((match = marker.exec(list)) && matches.length < 30) {
    matches.push({ index: marker.lastIndex, number: Number(match[1]) });
  }
  if (!matches.length) return [];
  const items = [];
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index;
    const end = i + 1 < matches.length
      ? list.lastIndexOf(matches[i + 1].number + ".", matches[i + 1].index)
      : list.length;
    const title = list.slice(start, end).trim().replace(/[;,]+$/, "").trim();
    if (title.length >= 2) items.push({ title: title.slice(0, 120), description: "" });
  }
  return items;
}

module.exports = { parseGoalMilestones };
