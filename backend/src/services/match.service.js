const prisma = require("../config/database");

// Find a match using either its UUID or public slug
async function findMatchByIdOrSlug(identifier, client = prisma) {
  if (typeof identifier !== "string" || !identifier.trim()) {
    return null;
  }

  const value = identifier.trim();

  // Check whether the identifier has UUID format
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value
    );

  // Search by UUID and slug, or slug only
  const where = isUuid
    ? {
        OR: [{ id: value }, { slug: value }],
      }
    : {
        slug: value,
      };

  return client.match.findFirst({
    where,
  });
}

module.exports = {
  findMatchByIdOrSlug,
};