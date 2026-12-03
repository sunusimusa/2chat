function isSafePublicGoalGroup(group, blockedNames, ownerBlockNames, memberBlockNames) {
  if (!group || group.privacy !== "public") return false;
  const ownerName = String(group.owner || "").toLowerCase();
  if (blockedNames.has(ownerName) || ownerBlockNames.has(ownerName)) return false;
  return !(group.members || []).some(name => {
    const normalized = String(name).toLowerCase();
    return blockedNames.has(normalized) || memberBlockNames.has(normalized);
  });
}
module.exports = { isSafePublicGoalGroup };
