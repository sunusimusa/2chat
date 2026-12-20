function buildPublicGroupFilter(username = null) {
  const publicFilter = { privacy: { $ne: "private" } };

  if (typeof username !== "string" || !username.trim()) {
    return publicFilter;
  }

  return {
    $or: [
      publicFilter,
      { members: username },
      { owner: username }
    ]
  };
}

module.exports = { buildPublicGroupFilter };
