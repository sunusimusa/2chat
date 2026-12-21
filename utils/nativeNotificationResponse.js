const ALLOWED_NOTIFICATION_FIELDS = [
  "_id",
  "text",
  "read",
  "createdAt"
];

function toNativeNotification(notification) {
  if (!notification || typeof notification !== "object") return null;
  const result = {};
  for (const field of ALLOWED_NOTIFICATION_FIELDS) {
    if (notification[field] !== undefined) result[field] = notification[field];
  }
  return result;
}

module.exports = { toNativeNotification };
