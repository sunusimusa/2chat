const PUBLIC_PROFILE_FIELDS = [
  "username",
  "firstName",
  "lastName",
  "avatar",
  "cover",
  "bio",
  "online",
  "lastSeen",
  "followers",
  "following",
  "isCreator",
  "creatorBadge",
  "verifiedBadgeStatus"
];

const OWNER_PROFILE_FIELDS = [
  "email",
  "phoneNumber",
  "phoneNumberVerified",
  "dateOfBirth",
  "accountType"
];

function toUserProfileResponse(user, isOwner, computed = {}) {
  if (!user) return null;

  const source = typeof user.toObject === "function"
    ? user.toObject()
    : user;

  const result = {};

  for (const field of PUBLIC_PROFILE_FIELDS) {
    if (source[field] !== undefined) {
      result[field] = source[field];
    }
  }

  if (isOwner) {
    for (const field of OWNER_PROFILE_FIELDS) {
      if (source[field] !== undefined) {
        result[field] = source[field];
      }
    }
  }

  if (typeof computed.verifiedBadgeActive === "boolean") {
    result.verifiedBadgeActive = computed.verifiedBadgeActive;
  }

  return result;
}

module.exports = { toUserProfileResponse };
