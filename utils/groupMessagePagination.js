function parseOptionalMessageLimit(value) {
  if (value === undefined) {
    return { provided: false, valid: true, limit: null };
  }

  const requested = Number(value);
  if (!Number.isInteger(requested) || requested < 1) {
    return { provided: true, valid: false, limit: null };
  }

  return {
    provided: true,
    valid: true,
    limit: Math.min(requested, 100)
  };
}

function parseOptionalMessageCursor(value) {
  if (value === undefined) return { provided: false, valid: true, cursor: null };
  if (typeof value !== "string" || !/^[a-f\\d]{24}$/i.test(value)) {
    return { provided: true, valid: false, cursor: null };
  }
  return { provided: true, valid: true, cursor: value };
}

module.exports = { parseOptionalMessageLimit, parseOptionalMessageCursor };
