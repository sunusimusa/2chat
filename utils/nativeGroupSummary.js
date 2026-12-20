function toNativeGroupSummary(group) {
  if (!group) return null;
  const members = Array.isArray(group.members) ? group.members : [];
  const value = (field, fallback = "") =>
    group[field] == null ? fallback : group[field];
  return {
    _id: String(group._id),
    name: value("name"),
    avatar: value("avatar"),
    description: value("description"),
    owner: value("owner"),
    privacy: value("privacy", "public"),
    memberCount: members.length,
    lastMessage: value("lastMessage"),
    lastMessageSender: value("lastMessageSender"),
    lastMessageTime: value("lastMessageTime", null),
    createdAt: value("createdAt", null),
    updatedAt: value("updatedAt", null)
  };
}
module.exports = { toNativeGroupSummary };
