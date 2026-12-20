function toPublicGroupSummary(group, username = null) {
  if (!group || typeof group !== "object") return null;

  const members = Array.isArray(group.members) ? group.members : [];
  const owner = typeof group.owner === "string" ? group.owner : "";

  return {
    _id: String(group._id || ""),
    name: typeof group.name === "string" ? group.name : "",
    description: typeof group.description === "string" ? group.description : "",
    avatar: typeof group.avatar === "string" ? group.avatar : "",
    cover: typeof group.cover === "string" ? group.cover : "",
    privacy: group.privacy === "private" ? "private" : "public",
    memberCount: Number.isFinite(group.memberCount)
      ? group.memberCount
      : members.length,
    isMember: typeof username === "string" && username.length > 0 &&
      (members.includes(username) || owner === username),
    isOwner: typeof username === "string" && username.length > 0 &&
      owner === username
  };
}

module.exports = { toPublicGroupSummary };
