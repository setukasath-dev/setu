/**
 * SETU Unified Versioned Quote & Calculation Engine (Shared by Backend & Frontend)
 * Single source of truth for budget parsing, multi-turn item/labor preservation,
 * integer-paise arithmetic, arithmetic-only intent, and zero hidden defaults.
 */

const WORD_NUM_MAP = {
  एक: 1, one: 1,
  दो: 2, two: 2,
  तीन: 3, three: 3,
  चार: 4, four: 4,
  पांच: 5, पाँच: 5, five: 5,
  छह: 6, छह्: 6, six: 6,
  सात: 7, seven: 7,
  आठ: 8, eight: 8,
  नौ: 9, nine: 9,
  दस: 10, ten: 10,
  ग्यारह: 11, eleven: 11,
  बारह: 12, twelve: 12,
  तेरह: 13, चौदह: 14,
  पंद्रह: 15, fifteen: 15,
  बीस: 20, twenty: 20,
  पच्चीस: 25, तीस: 30, चालीस: 40,
  पचास: 50, fifty: 50,
  साठ: 60, सत्तर: 70, अस्सी: 80, नब्बे: 90,
  सौ: 100, hundred: 100,
};

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
function normalizeDigits(text = '') {
  let out = String(text || '');
  for (let i = 0; i < 10; i += 1) {
    out = out.replaceAll(DEVANAGARI_DIGITS[i], String(i));
  }
  return out;
}

function toPaise(rupees) {
  const n = Number(rupees);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100);
}

function fromPaise(paise) {
  const p = Number(paise);
  if (!Number.isFinite(p)) return 0;
  return Math.round(p) / 100;
}

function roundMoney(value) {
  return fromPaise(toPaise(value));
}

function roundWholeRupee(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n);
}

function parseNumberToken(tok) {
  if (tok === undefined || tok === null) return null;
  const raw = normalizeDigits(String(tok)).trim().toLowerCase().replace(/,/g, '');
  if (!raw) return null;
  if (/^\d+(?:\.\d+)?$/.test(raw)) {
    const n = parseFloat(raw);
    return Number.isFinite(n) ? n : null;
  }
  if (Object.prototype.hasOwnProperty.call(WORD_NUM_MAP, raw)) {
    return WORD_NUM_MAP[raw];
  }
  return null;
}

function isArithmeticOnlyRequest(text = '') {
  const clean = normalizeDigits(text).toLowerCase();
  const explicitOnly =
    /(?:sirf|only|just|केवल|सिर्फ)\s+(?:total|hisaab|hisab|calculation|bachat|remaining|balance|yog|योग|कुल|हिसाब|बचत)/i.test(clean) ||
    /(?:design|डिज़ाइन|डिजाइन|photo|फोटो|3d|video|shopping|quote\s*card|booking)\s*(?:mat|na|nahi|don't|do\s+not|मत|नहीं)/i.test(clean) ||
    /(?:don't|do\s+not)\s+(?:make|show|create|generate)\s+(?:a\s+)?(?:design|photo|image|3d|video|quote)/i.test(clean);
  const asksVisual = /\b(?:show|make|create|generate|banao|dikhao)\s+(?:a\s+)?(?:design|photo|image|3d|video|model)\b/i.test(clean) &&
    !/(?:mat|na|nahi|don't|do\s+not|मत|नहीं)/i.test(clean);
  return Boolean(explicitOnly && !asksVisual);
}

/**
 * Strips unit-rate phrases (₹900/day, at ₹2,450 each, helper ₹500/day, 450 x 100 plates)
 * before attempting contextual budget extraction so item rates NEVER overwrite the customer's budget.
 */
function stripRateTokensForBudget(rawText = '') {
  return normalizeDigits(rawText)
    .replace(/,/g, '')
    .replace(/(?:₹|rs\.?|inr)?\s*\d+(?:\.\d+)?\s*(?:\/\s*[a-zA-Z\u0900-\u097F.]+|each\b|per\s+[a-zA-Z\u0900-\u097F]+|प्रति\s+[a-zA-Z\u0900-\u097F]+|प्रत्येक)/gi, ' ')
    .replace(/\b(?:at|@)\s*(?:₹|rs\.?|inr)?\s*\d+(?:\.\d+)?(?:\s*(?:each\b|\/\w+|per\s+\w+))?/gi, ' ')
    .replace(/(?:\bhelper|\bhelpers|\bcarpenter|\bmistri|\bmason|\bplumber|\belectrician|\bpainter|\bwelder|\bdriver|\bworker|हेल्पर|कारीगर|बढ़ई|बढई|मिस्त्री|मजदूर|पेंटर|प्लंबर)\s*(?:at|@|:|=)?\s*(?:₹|rs\.?|inr)?\s*\d+(?:\.\d+)?/gi, ' ')
    .replace(/\d+(?:\.\d+)?\s*[x×*]\s*\d+(?:\.\d+)?/gi, ' ')
    .replace(/(?:\bdelivery|\btransport|\bshipping|\bfreight|भाड़ा|डिलीवरी)\s*(?:charge|charges|fee)?\s*(?:of|is|:|=)?\s*(?:₹|rs\.?|inr)?\s*\d+(?:\.\d+)?/gi, ' ');
}

function parseSingleExplicitBudget(candidateText = '') {
  const cleanRaw = normalizeDigits(candidateText).replace(/,/g, '').trim();
  if (!cleanRaw) return null;
  if (/(?:बजट|budget|rs|₹)\s*[:=]?\s*-\d+/i.test(cleanRaw)) return null;

  const hasRatePattern = /(?:\/\s*(?:day|din|दिन|hr|sqft|sheet|plate|pc|unit)|\beach\b|\bper\s+(?:day|sheet|plate|unit|sqft)\b|प्रति\s+(?:दिन|शीट|प्लेट)|प्रत्येक|at\s*₹?\s*\d)/i.test(cleanRaw);
  const hasExplicitBudgetWord = /(?:बजट|budget|total\s+budget|max\s+budget|under\b|अंदर|तक\s+का|में\s+बन|में\s+कर|set\s+budget)/i.test(cleanRaw);

  const sanitizedForBudget = stripRateTokensForBudget(cleanRaw);
  const targetForMultipliers = hasRatePattern && !hasExplicitBudgetWord ? sanitizedForBudget : cleanRaw;

  if (/डेढ़\s*(?:लाख|lakh|lac)/i.test(targetForMultipliers)) return 150000;
  if (/सवा\s*(?:लाख|lakh|lac)/i.test(targetForMultipliers)) return 125000;
  if (/ढाई\s*(?:लाख|lakh|lac)/i.test(targetForMultipliers)) return 250000;
  if (/आधा\s*(?:लाख|lakh|lac)/i.test(targetForMultipliers)) return 50000;
  if (/पौने\s*दो\s*(?:लाख|lakh|lac)/i.test(targetForMultipliers)) return 175000;
  if (/डेढ़\s*(?:हजार|हज़ार|hajar)/i.test(targetForMultipliers)) return 1500;

  const compoundLakhHajar = targetForMultipliers.match(/(\S+)\s*(?:लाख|lakh|lac)\s+(\S+)\s*(?:हजार|हज़ार|hajar)/i);
  if (compoundLakhHajar) {
    const l = parseNumberToken(compoundLakhHajar[1]);
    const h = parseNumberToken(compoundLakhHajar[2]);
    if (l && h) return Math.round(l * 100000 + h * 1000);
  }

  for (const [w, n] of Object.entries(WORD_NUM_MAP)) {
    if (n > 90) continue;
    if (new RegExp(`${w}\\s*(?:लाख|lakh|lac)`, 'i').test(targetForMultipliers)) {
      const val = n * 100000;
      if (val >= 1000 && val <= 50000000) return val;
    }
    if (new RegExp(`${w}\\s*(?:हजार|हज़ार|hajar)`, 'i').test(targetForMultipliers)) {
      const val = n * 1000;
      if (val >= 500 && val <= 50000000) return val;
    }
  }

  const crMatch = targetForMultipliers.match(/(\d+(?:\.\d+)?)\s*(?:करोड़|करोड|crore|cr\b)/i);
  if (crMatch) {
    const val = Math.round(parseFloat(crMatch[1]) * 10000000);
    if (val >= 100000 && val <= 50000000) return val;
  }

  const sadheLakh = targetForMultipliers.match(/साढ़े\s*(\d+(?:\.\d+)?)\s*(?:लाख|lakh|lac)/i);
  if (sadheLakh) {
    const val = Math.round((parseFloat(sadheLakh[1]) + 0.5) * 100000);
    if (val >= 50000 && val <= 50000000) return val;
  }

  const lakhMatch = targetForMultipliers.match(/(\d+(?:\.\d+)?)\s*(?:लाख|lakh|lac)/i);
  if (lakhMatch) {
    const val = Math.round(parseFloat(lakhMatch[1]) * 100000);
    if (val >= 1000 && val <= 50000000) return val;
  }

  const kMatch = targetForMultipliers.match(/(\d+(?:\.\d+)?)\s*(?:हजार|हज़ार|hajar|k\b)/i);
  if (kMatch) {
    const val = Math.round(parseFloat(kMatch[1]) * 1000);
    if (val >= 500 && val <= 50000000) return val;
  }

  const explicitMatch =
    sanitizedForBudget.match(/(?:बजट|budget|under|अंदर|के\s*अंदर)\s*(?:is|to|of|at|around|करीब|लगभग|[:=])?\s*(?:₹|rs\.?|inr)?\s*(\d{3,7})\b/i) ||
    sanitizedForBudget.match(/\b(\d{4,7})\s*(?:रुपये|रुपए|rs\.?|rupees?)?\s*(?:तक\s*का\s*बजट|का\s*बजट|budget\b|के\s*अंदर)/i);
  if (explicitMatch) {
    const val = Number(explicitMatch[1]);
    if (val >= 500 && val <= 50000000) return val;
  }

  if (!hasRatePattern) {
    const bareRupeeMatch = sanitizedForBudget.match(/(?:₹|rs\.?|inr)\s*(\d{4,7})\b(?!\s*(?:\/|each|per|प्रति|प्रत्येक))/i);
    if (bareRupeeMatch) {
      const val = Number(bareRupeeMatch[1]);
      if (val >= 1000 && val <= 50000000) return val;
    }
  }

  return null;
}

function parseExplicitBudget(text = '', currentBudget = 0, fallbackHistoryTexts = []) {
  const latestExplicit = parseSingleExplicitBudget(text);
  if (latestExplicit !== null) return latestExplicit;

  const uiVal = Number(currentBudget);
  if (Number.isFinite(uiVal) && uiVal >= 500 && uiVal <= 50000000) {
    return Math.round(uiVal);
  }

  if (Array.isArray(fallbackHistoryTexts)) {
    for (let i = fallbackHistoryTexts.length - 1; i >= 0; i -= 1) {
      const histVal = parseSingleExplicitBudget(fallbackHistoryTexts[i]);
      if (histVal !== null) return histVal;
    }
  }
  return null;
}

const QTY_TOKEN = '(\\d+(?:\\.\\d+)?|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|दस|one|two|three|four|five|six|seven|eight|nine|ten)';
const FORBIDDEN_MATERIAL_WORDS = /^(?:aur|and|or|plus|with|for|at|per|each|helper|helpers|carpenter|mason|mistri|plumber|electrician|painter|welder|driver|worker|karigar|labor|labour|days?|din|दिन|budget|बजट|delivery|transport|भाड़ा|डिलीवरी|हेल्पर|कारीगर|बढ़ई|बढई|मिस्त्री|मजदूर|पेंटर|प्लंबर|और|व|एवं|या|प्रति|प्रत्येक|dono|दोनों|both|wahi|वही|rates?|sirf|सिर्फ|केवल|only|total|hisaab|hisab|bachat)\b/i;
const PRIMARY_ROLE_PATTERN = '(?:carpenter|mason|mistri|plumber|electrician|painter|welder|driver|worker|karigar|technician|कारीगर|बढ़ई|बढई|मिस्त्री|प्लंबर|इलेक्ट्रीशियन|पेंटर|वेल्डर|मजदूर)';

/**
 * Extracts deterministic labor, material line items, unit counts, delivery charges & tax
 * while keeping labour strictly separate from materials and preserving unspecified fields across follow-ups.
 */
function parseStructuredQuoteInputs(text = '', prevState = null, options = {}) {
  const raw = normalizeDigits(text).replace(/,/g, '').trim();
  const isNewJobReset = Boolean(options?.resetDraft) || /\b(?:new\s+job|naya\s+kaam|नया\s+काम|अलग\s+काम|fresh\s+estimate)\b/i.test(raw);
  const base = !isNewJobReset && prevState && typeof prevState === 'object' ? prevState : {};

  let days = base.days || null;
  let dailyRate = Number(base.dailyRate) || 0;
  let helperRate = Number(base.helperRate) || 0;
  let primaryHeadcount = Number(base.primaryHeadcount) || 1;
  let helperHeadcount = Number(base.helperHeadcount) || 1;
  let materials = Array.isArray(base.materials) ? base.materials.map((m) => ({ ...m })) : [];
  let deliveryCharge = base.deliveryCharge !== undefined ? base.deliveryCharge : null;
  let deliveryKnown = Boolean(base.deliveryKnown);
  let assumeNoExtras = Boolean(base.assumeNoExtras);
  let taxPercent = Number(base.taxPercent) || 0;
  let discountAmount = Number(base.discountAmount) || 0;
  const arithmeticOnly = isArithmeticOnlyRequest(raw);

  if (/assume\s+no\s+extras|no\s+extras|कोई\s+अतिरिक्त\s+नहीं/i.test(raw)) {
    assumeNoExtras = true;
  }

  // 1. Parse days ("2 days", "3 din", "तीन दिन", "Ab 3 din ka?", "dono 2 din") — exclude Devanagari danda U+0964/U+0965 from letter range
  const daysMatch = raw.match(new RegExp(`${QTY_TOKEN}\\s*(?:days?|din|दिन)(?![a-zA-Z\\u0900-\\u0963\\u0966-\\u097F])`, 'i'));
  if (daysMatch) {
    const dVal = parseNumberToken(daysMatch[1]);
    if (dVal && dVal > 0 && dVal <= 365) days = dVal;
  }

  // 2. Parse helper rate ("helper ₹500/day", "हेल्पर ₹500 प्रति दिन", "हेल्पर 500")
  const helperMatch =
    raw.match(/(?:helper|helpers|हेल्पर)\s*(?:at|@|rate|is|:|=)?\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)/i) ||
    raw.match(/(?:₹|rs\.?|inr)\s*(\d+(?:\.\d+)?)\s*(?:\/\s*(?:day|din|दिन)|per\s+day|प्रति\s*दिन)?\s*(?:for\s*)?(?:helper|helpers|हेल्पर)(?![a-zA-Z\u0900-\u0963\u0966-\u097F])/i);
  if (helperMatch) {
    const hr = Number(helperMatch[1]);
    if (Number.isFinite(hr) && hr >= 0) helperRate = roundMoney(hr);
  }

  // 3. Parse primary karigar daily rate ("Carpenter ₹900 aur helper ₹500 per day", "painter ₹800/day", "₹900 per day")
  const textWithoutHelper = raw
    .replace(/(?:helper|helpers|हेल्पर)\s*(?:at|@|rate|is|:|=)?\s*(?:₹|rs\.?|inr)?\s*\d+(?:\.\d+)?(?:\s*(?:\/\s*(?:day|din|दिन)|per\s+day|प्रति\s*दिन))?/gi, ' ')
    .replace(/(?:₹|rs\.?|inr)?\s*\d+(?:\.\d+)?\s*(?:\/\s*(?:day|din|दिन)|per\s+day|प्रति\s*दिन)?\s*(?:for\s*)?(?:helper|helpers|हेल्पर)(?![a-zA-Z\u0900-\u0963\u0966-\u097F])/gi, ' ');

  const namedPrimaryRateMatch = textWithoutHelper.match(
    new RegExp(`(?:${QTY_TOKEN}\\s+)?${PRIMARY_ROLE_PATTERN}\\s*(?:at|@|rate|is|:|=)?\\s*(?:₹|rs\\.?|inr)?\\s*(\\d+(?:\\.\\d+)?)`, 'i')
  );
  const perDayFallbackMatch =
    textWithoutHelper.match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:\/\s*(?:day|din|दिन)|per\s+day|प्रति\s*दिन)/i) ||
    textWithoutHelper.match(/\b(?:days?|din|दिन)\s*(?:at|@)\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)/i);

  if (namedPrimaryRateMatch) {
    const hc = parseNumberToken(namedPrimaryRateMatch[1]);
    const dr = Number(namedPrimaryRateMatch[2]);
    if (hc && hc >= 1 && hc <= 50) primaryHeadcount = hc;
    if (Number.isFinite(dr) && dr > 0) dailyRate = roundMoney(dr);
  } else if (perDayFallbackMatch) {
    const dr = Number(perDayFallbackMatch[1]);
    if (Number.isFinite(dr) && dr > 0) dailyRate = roundMoney(dr);
  }

  // Combo formula "(850 + 500) x 2 + 3100"
  const comboFormula = raw.match(/\(?\s*(?:₹|rs\.?)?\s*(\d+)\s*\+\s*(?:₹|rs\.?)?\s*(\d+)\s*\)?\s*[x×*]\s*(\d+)(?:\s*\+\s*(?:₹|rs\.?)?\s*(\d+))?/i);
  if (comboFormula) {
    dailyRate = Number(comboFormula[1]) || dailyRate;
    helperRate = Number(comboFormula[2]) || helperRate;
    days = Number(comboFormula[3]) || days;
    if (comboFormula[4]) {
      const matLump = roundWholeRupee(Number(comboFormula[4]));
      if (matLump > 0) {
        materials.push({
          id: 'item_formula_material',
          name: 'निर्धारित सामग्री पैकेज',
          qty: 1,
          unitRate: matLump,
          unit: 'लॉट',
          amount: matLump,
        });
      }
    }
  }

  // 4. Parse explicit material line items with STRICT guard against currency-prefixed rates & labour words!
  const extractedItems = [];
  // Require start of string, whitespace, or punctuation — NEVER ₹ / rs / digit immediately before quantity!
  const itemPattern1 = new RegExp(
    `(?:^|[.,;\\n\\r!।]|\\s)${QTY_TOKEN}\\s+([a-zA-Z\\u0900-\\u097F][a-zA-Z\\u0900-\\u097F\\s-]{1,36}?)\\s+(?:(?:at|@|of|costing)\\s*(?:₹|rs\\.?|inr)?\\s*|(?:की\\s*दर\\s*से|भाव\\s*)?(?:₹|rs\\.?|inr)\\s*)(\\d+(?:\\.\\d+)?)(?:\\s*(?:each|per\\s+[a-zA-Z]+|\\/[a-zA-Z]+|प्रति\\s+[\\u0900-\\u097Fa-zA-Z]+|प्रत्येक))?`,
    'gi'
  );
  let m;
  while ((m = itemPattern1.exec(raw)) !== null) {
    const matchStart = m.index;
    const prefixSlice = raw.slice(Math.max(0, matchStart - 6), matchStart + 1);
    // Reject if preceded by currency symbol (e.g., "₹900 aur helper ₹500")!
    if (/(?:₹|rs\.?|inr)\s*$/i.test(prefixSlice)) continue;

    const q = parseNumberToken(m[1]);
    const label = String(m[2] || '').trim().replace(/\s+/g, ' ');
    const rate = Number(m[3]);
    if (!q || !label || !Number.isFinite(rate) || rate <= 0) continue;
    // Reject if label starts with or equals forbidden labour/conjunction tokens!
    if (FORBIDDEN_MATERIAL_WORDS.test(label)) continue;
    if (new RegExp(`\\b(?:helper|carpenter|mason|plumber|electrician|painter|हेल्पर|कारीगर|बढ़ई|बढई|मिस्त्री)\\b`, 'i').test(label)) continue;
    // Also reject if the quantity token came straight from a "budget ₹12000" or "days 2" phrase
    const normId = label.toLowerCase().replace(/s$/, '').replace(/[^a-z0-9\u0900-\u097f]+/g, '_');
    extractedItems.push({
      id: `item_${normId}`,
      name: label,
      qty: q,
      unitRate: roundMoney(rate),
      unit: label.split(' ').pop() || 'unit',
      amount: fromPaise(Math.round(q * toPaise(rate))),
    });
  }

  // Pattern 2: "catering at ₹450 x 100 plates" or "₹450 × 100 plates"
  const itemPattern2 = /(?:([a-zA-Z\u0900-\u097F]{3,24})\s+(?:at|@)\s*)?(?:₹|rs\.?|inr)\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*([a-zA-Z\u0900-\u097F]{2,20})?/gi;
  while ((m = itemPattern2.exec(raw)) !== null) {
    const label = String(m[1] || m[4] || 'आइटम').trim();
    if (FORBIDDEN_MATERIAL_WORDS.test(label)) continue;
    const rate = Number(m[2]);
    const q = Number(m[3]);
    if (q > 0 && rate > 0) {
      const normId2 = label.toLowerCase().replace(/s$/, '').replace(/[^a-z0-9\u0900-\u097f]+/g, '_');
      extractedItems.push({
        id: `item_${normId2}`,
        name: m[1] ? `${m[1]} (${m[4] || 'unit'})` : label,
        qty: q,
        unitRate: roundMoney(rate),
        unit: m[4] || 'unit',
        amount: fromPaise(Math.round(q * toPaise(rate))),
      });
    }
  }

  if (extractedItems.length > 0) {
    const map = new Map(materials.map((it) => [it.id, it]));
    for (const ex of extractedItems) {
      map.set(ex.id, ex); // de-duplicate by canonical item id
    }
    materials = Array.from(map.values());
  }

  // 5. Parse explicit delivery / transport / GST / discount
  const delivMatch = raw.match(/(?:\bdelivery|\btransport|\bfreight|\bshipping|डिलीवरी|भाड़ा)\s*(?:charge|charges|fee)?\s*(?:is|of|at|:|=)?\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)/i);
  if (delivMatch) {
    deliveryCharge = roundMoney(Number(delivMatch[1]));
    deliveryKnown = true;
  } else if (/\b(?:free\s+delivery|zero\s+delivery|मुफ्त\s+डिलीवरी)\b/i.test(raw)) {
    deliveryCharge = 0;
    deliveryKnown = true;
  }

  const taxMatch = raw.match(/\b(?:gst|tax)\s*(?:is|at|@|:|=)?\s*(\d+(?:\.\d+)?)\s*%/i);
  if (taxMatch) {
    taxPercent = Math.max(0, Math.min(28, Number(taxMatch[1])));
  }

  const discMatch = raw.match(/(?:\bdiscount|छूट)\s*(?:of|is|:|=)?\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)/i);
  if (discMatch) {
    discountAmount = Math.max(0, roundMoney(Number(discMatch[1])));
  }

  const nextRevision = (Number(base.revision) || 0) + 1;
  const budget = parseExplicitBudget(raw, base.budget || 0, []);

  return {
    revision: nextRevision,
    budget,
    days,
    dailyRate,
    helperRate,
    primaryHeadcount,
    helperHeadcount,
    materials,
    deliveryCharge: deliveryCharge !== null ? deliveryCharge : 0,
    deliveryKnown,
    assumeNoExtras,
    taxPercent,
    discountAmount,
    arithmeticOnly,
    hasExplicitSpec: Boolean(days || dailyRate || helperRate || materials.length > 0 || deliveryKnown),
  };
}

/**
 * Computes authoritative totals using integer paise arithmetic to avoid floating-point drift.
 */
function calculateDeterministicQuote(state = {}) {
  const days = Number(state.days) || 0;
  const dailyRatePaise = toPaise(state.dailyRate || 0);
  const helperRatePaise = toPaise(state.helperRate || 0);
  const primaryHeadcount = Math.max(1, Number(state.primaryHeadcount) || 1);
  const helperHeadcount = Math.max(1, Number(state.helperHeadcount) || 1);
  const materials = Array.isArray(state.materials) ? state.materials : [];
  const deliveryPaise = state.deliveryKnown ? Math.max(0, toPaise(state.deliveryCharge || 0)) : 0;
  const discountPaise = Math.max(0, toPaise(state.discountAmount || 0));
  const taxPercent = Math.max(0, Number(state.taxPercent || 0));
  const budgetPaise = state.budget && Number(state.budget) > 0 ? toPaise(state.budget) : null;

  const effDays = days > 0 ? days : (dailyRatePaise > 0 || helperRatePaise > 0 ? 1 : 0);
  const carpenterPaise = Math.round(effDays * primaryHeadcount * dailyRatePaise);
  const helperPaise = Math.round(effDays * helperHeadcount * helperRatePaise);
  const laborPaise = carpenterPaise + helperPaise;

  const computedItems = materials.map((it) => {
    const qty = Math.max(0, Number(it.qty) || 0);
    const unitRatePaise = Math.max(0, toPaise(it.unitRate || 0));
    const amountPaise = Math.round(qty * unitRatePaise);
    return {
      ...it,
      qty,
      unitRate: fromPaise(unitRatePaise),
      amount: fromPaise(amountPaise),
      _amountPaise: amountPaise,
    };
  });
  const materialPaise = computedItems.reduce((s, it) => s + it._amountPaise, 0);
  const cleanItems = computedItems.map(({ _amountPaise, ...rest }) => rest);

  const subtotalPaise = laborPaise + materialPaise;
  const taxPaise = taxPercent > 0 ? Math.round((subtotalPaise * taxPercent) / 100) : 0;
  const grandTotalPaise = Math.max(0, subtotalPaise + deliveryPaise + taxPaise - discountPaise);
  const remainingPaise = budgetPaise !== null ? budgetPaise - grandTotalPaise : null;
  const isOverBudget = budgetPaise !== null && grandTotalPaise > budgetPaise;

  const pendingCharges = [];
  if (!state.assumeNoExtras && !state.arithmeticOnly) {
    if (!state.deliveryKnown) pendingCharges.push('डिलीवरी/ट्रांसपोर्ट शुल्क');
    if (taxPercent <= 0) pendingCharges.push('लागू टैक्स (GST यदि लागू हो)');
  }

  return {
    revision: Number(state.revision) || 1,
    isProvisional: true,
    arithmeticOnly: Boolean(state.arithmeticOnly),
    budget: budgetPaise !== null ? fromPaise(budgetPaise) : null,
    days: effDays,
    dailyRate: fromPaise(dailyRatePaise),
    helperRate: fromPaise(helperRatePaise),
    carpenterTotal: fromPaise(carpenterPaise),
    helperTotal: fromPaise(helperPaise),
    laborTotal: fromPaise(laborPaise),
    materials: cleanItems,
    materialTotal: fromPaise(materialPaise),
    deliveryCharge: fromPaise(deliveryPaise),
    deliveryKnown: Boolean(state.deliveryKnown),
    taxPercent,
    taxAmount: fromPaise(taxPaise),
    discountAmount: fromPaise(discountPaise),
    subtotal: fromPaise(subtotalPaise),
    grandTotal: fromPaise(grandTotalPaise),
    grandTotalPaise,
    remainingBudget: remainingPaise !== null ? fromPaise(remainingPaise) : null,
    isOverBudget,
    overBudgetBy: isOverBudget ? fromPaise(grandTotalPaise - budgetPaise) : 0,
    assumeNoExtras: Boolean(state.assumeNoExtras),
    pendingCharges,
    pendingChargesLabelHi:
      pendingCharges.length > 0
        ? `उपरोक्त उप-कुल (Subtotal) के अलावा ${pendingCharges.join(' व ')} वास्तविक अनुसार अलग रहेंगे।`
        : state.arithmeticOnly
        ? 'केवल बताए गए मदों की सटीक गणना।'
        : 'कोई छिपा हुआ अतिरिक्त शुल्क शामिल नहीं है।',
  };
}

/**
 * Unified unit-rate booking calculator shared by BookingModal & backend /api/bookings.
 * Never invents missing contractor rates or universal defaults.
 */
function calculateUnitBookingTotal({
  qty = 1,
  unitRate = null,
  helperRate = null,
  isDailyLike = false,
  includeHelper = false,
  materialTotal = 0,
  deliveryCharge = 0,
  taxAmount = 0,
}) {
  const safeQty = Number(qty);
  const validQty = Number.isFinite(safeQty) && safeQty > 0 ? safeQty : 0;
  const masterRatePaise = unitRate !== null && unitRate !== undefined ? toPaise(unitRate) : 0;
  const helperPaise = helperRate !== null && helperRate !== undefined ? toPaise(helperRate) : 0;
  const matPaise = Math.max(0, toPaise(materialTotal));
  const delivPaise = Math.max(0, toPaise(deliveryCharge));
  const taxPaise = Math.max(0, toPaise(taxAmount));

  if (!Number.isFinite(masterRatePaise) || masterRatePaise <= 0) {
    const totalPaise = matPaise + delivPaise + taxPaise;
    return {
      rateMissing: true,
      priceDisplayHi: 'भाव पूछें (Ask for quote)',
      laborTotal: 0,
      materialTotal: fromPaise(matPaise),
      deliveryCharge: fromPaise(delivPaise),
      taxAmount: fromPaise(taxPaise),
      grandTotal: fromPaise(totalPaise),
      isProvisional: true,
    };
  }

  const effectiveAddPaise = isDailyLike && includeHelper && helperPaise > 0 ? helperPaise : 0;
  const laborPaise = validQty > 0 ? Math.round(validQty * (masterRatePaise + effectiveAddPaise)) : 0;
  const grandTotalPaise = laborPaise + matPaise + delivPaise + taxPaise;

  return {
    rateMissing: false,
    priceDisplayHi: `₹${fromPaise(grandTotalPaise).toLocaleString('en-IN')}`,
    laborTotal: fromPaise(laborPaise),
    materialTotal: fromPaise(matPaise),
    deliveryCharge: fromPaise(delivPaise),
    taxAmount: fromPaise(taxPaise),
    grandTotal: fromPaise(grandTotalPaise),
    isProvisional: true,
  };
}

module.exports = {
  WORD_NUM_MAP,
  normalizeDigits,
  toPaise,
  fromPaise,
  roundMoney,
  roundWholeRupee,
  isArithmeticOnlyRequest,
  stripRateTokensForBudget,
  parseSingleExplicitBudget,
  parseExplicitBudget,
  parseStructuredQuoteInputs,
  calculateDeterministicQuote,
  calculateUnitBookingTotal,
};
