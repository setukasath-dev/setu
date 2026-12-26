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
  introFreeDays: 30,
  summaryHi: 'शुरुआती 30 दिन ₹0 प्लेटफॉर्म शुल्क। उसके बाद लागू सेवा शुल्क स्वामी (Owner) द्वारा अंतिम पुष्टि के बाद स्पष्ट रूप से प्रकाशित किया जाएगा।',
  summaryEn: 'First 30 days ₹0 platform fee. Any post-trial service fee is pending final owner confirmation before paid bookings open.',
  summaryHg: 'Pehle 30 din ₹0 platform fee. Baad ke service charges owner policy confirmation ke baad hi lagoo honge.',
  shortTagHi: '30 दिन ₹0 • बाद का शुल्क पुष्टि लंबित',
  shortTagEn: '30d ₹0 • Post-trial fee pending',
  shortTagHg: '30d ₹0 • Fee policy pending',
  paidConsentNoticeHi: 'वर्तमान में पेड कमिशन नीति अंतिम पुष्टि हेतु प्रतीक्षित है — कोई स्वचालित शुल्क नहीं काटा जाएगा।',
  paidConsentNoticeEn: 'Paid fee policy is awaiting final owner approval — no commission is charged during preview.',
});

module.exports = {
  SETU_FEE_POLICY,
};
