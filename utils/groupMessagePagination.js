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

module.exports = { parseOptionalMessageLimit };
