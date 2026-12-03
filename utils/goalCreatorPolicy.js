function buildGoalCreatorFilter(creatorIds, requester) {
  const requesterId = requester && requester._id;
  const blockedIds = (requester && requester.blockedUsers || []).map(id => String(id));
  return {
    _id: { $in: creatorIds, $nin: blockedIds, $ne: requesterId },
    blockedUsers: { $ne: requesterId },
    isSuspended: { $ne: true },
    deletionScheduledFor: null
  };
}

function isFollowingCreator(username, following) {
  const normalized = String(username || "").toLowerCase();
  return (following || []).some(name => String(name).toLowerCase() === normalized);
}

module.exports = { buildGoalCreatorFilter, isFollowingCreator };
