/**
 * Default Official SETU Company Identity & Strict Category-Wise Job Matcher
 * Single source of truth shared across backend (p3Routes.js) and frontend dashboards.
 */
const OFFICIAL_SETU_COMPANY = Object.freeze({
  userId: 'SETU-COMPANY-OFFICIAL',
  name: 'SETU Official',
  companyName: 'SETU Official Company',
  role: 'ADMIN',
  verified: true,
});

function normToken(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s\-/]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function collectPartnerCategorySet(partner = {}) {
  const out = new Set();
  const push = (val) => {
    const t = normToken(val);
    if (t && t !== 'all' && t !== 'general') out.add(t);
  };
  if (!partner || typeof partner !== 'object') return out;
  push(partner.category);
  push(partner.supplyCategoryId);
  push(partner.industry);
  if (Array.isArray(partner.services)) partner.services.forEach(push);
  if (Array.isArray(partner.subCategories)) {
    partner.subCategories.forEach((s) => {
      push(s);
      String(s || '')
        .toLowerCase()
        .split(/[\s,/()]+/)
        .filter((w) => w.length >= 3)
        .forEach(push);
    });
  }
  return out;
}

/**
 * Strictly checks if a job belongs in a specific partner's dashboard.
 * NEVER falls through to a default category like 'building'.
 */
function doesJobMatchPartnerTags(job, partner, partnerRole = 'CONTRACTOR') {
  if (!job || typeof job !== 'object') return false;
  const roleUpper = String(partnerRole || 'CONTRACTOR').toUpperCase();
  const audience = String(job.targetAudience || (job.category === 'supplier' ? 'VENDOR' : 'CONTRACTOR')).toUpperCase();

  if (audience === 'VENDOR' && roleUpper !== 'VENDOR') return false;
  if (audience === 'CONTRACTOR' && roleUpper === 'VENDOR') return false;

  const jobCat = normToken(job.category || '');
  const jobDomain = normToken(job.projectDomainId || '');
  const reqSkills = Array.isArray(job.requiredSkills)
    ? job.requiredSkills.map((s) => normToken(s)).filter(Boolean)
    : [];

  // Explicitly targeted to ALL categories within that audience
  if (jobCat === 'all' && !jobDomain && reqSkills.length === 0) return true;

  const partnerTags = collectPartnerCategorySet(partner);
  if (partnerTags.size === 0) return false;

  if (jobCat && jobCat !== 'all' && partnerTags.has(jobCat)) return true;
  if (jobDomain && partnerTags.has(jobDomain)) return true;

  // Check exact skill/tag overlap (tokens >= 3 chars)
  const partnerBlob = Array.from(partnerTags).join(' ');
  for (const rs of reqSkills) {
    if (partnerTags.has(rs)) return true;
    const words = rs.split('_').filter((w) => w.length >= 3);
    if (words.some((w) => partnerTags.has(w) || partnerBlob.includes(w))) return true;
  }

  return false;
}

module.exports = {
  OFFICIAL_SETU_COMPANY,
  collectPartnerCategorySet,
  doesJobMatchPartnerTags,
};
