function isGroupMember(group, username) {
  if (!group || typeof username !== "string" || !username.trim()) {
    return false;
  }

  const members = Array.isArray(group.members) ? group.members : [];
  return members.includes(username) || group.owner === username;
}

module.exports = { isGroupMember };
