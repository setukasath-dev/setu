/**
 * SETU Single Source of Truth — Versioned Partner Fee Policy
 *
 * IMPORTANT: Paid commission / escrow deduction rates are currently PENDING
 * owner confirmation. While policyConfirmed === false, NO conflicting fee
 * percentage (5% vs 1% capped at ₹35) may be advertised as binding commercial
 * consent anywhere in the UI or API.
 */
const SETU_FEE_POLICY = Object.freeze({
  version: 'draft-pending-owner-v1',
  policyConfirmed: false,
  scopeStatus: 'PENDING_OWNER_CONFIRMATION',
  introFreeDays: 30,
  proposedPostTrialPercent: 1,
  proposedPostTrialCapInr: 35,
  chargedDuringPreview: 0,
  summaryHi: 'शुरुआती 30 दिन ₹0 प्लेटफॉर्म शुल्क। इसके बाद प्रस्तावित शुल्क 1% (अधिकतम ₹35 कैप) — अंतिम गणना दायरा व देनदार (payer) स्वामी की पुष्टि हेतु लंबित है, अभी ₹0 काटा जाता है।',
  summaryEn: 'Zero platform fee for the first 30 days, followed by a proposed 1% capped at ₹35. Exact calculation scope and responsible payer are pending final owner confirmation — ₹0 is charged during preview.',
  summaryHg: 'Pehle 30 din ₹0 platform fee, uske baad proposed 1% (max ₹35 cap). Exact calculation scope aur payer owner confirmation ke baad hi lagoo hoga — abhi ₹0 kat raha hai.',
  shortTagHi: '30 दिन ₹0 • बाद में 1% (अधिकतम ₹35, पुष्टि लंबित)',
  shortTagEn: '30d ₹0 • Then 1% cap ₹35 (scope pending)',
  shortTagHg: '30d ₹0 • Baad mein 1% cap ₹35 (pending)',
  paidConsentNoticeHi: 'गणना दायरा व देनदार स्वामी की पुष्टि हेतु लंबित है — अभी कोई स्वचालित शुल्क नहीं काटा जाता।',
  paidConsentNoticeEn: 'Exact fee scope and responsible payer await final owner confirmation — ₹0 platform fee is deducted during preview.',
});

module.exports = {
  SETU_FEE_POLICY,
};
