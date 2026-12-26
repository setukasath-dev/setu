/**
 * SETU Strict Partner Ownership & Contact Normalization Module
 * Used identically across admin metrics joins, KYC detail, single review,
 * bulk approval, material scoping, exports, and notifications.
 *
 * SECURITY INVARIANT:
 * - NEVER joins records by phone, contactMobile, name, or empty strings.
 * - Resolves ownership strictly via:
 *     applicationId -> kyc.userId -> exact User(_id/id) -> role profile (userId / linked profileId)
 * - Flags missing, ambiguous, or mismatched links BEFORE any write occurs.
 */

function normalizeId(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    if (typeof val.toHexString === 'function') return String(val.toHexString()).trim();
    if (val._id !== undefined && val._id !== val) return normalizeId(val._id);
    if (val.id !== undefined && val.id !== val) return normalizeId(val.id);
    if (val.customId !== undefined && val.customId !== val) return normalizeId(val.customId);
    return '';
  }
  const s = String(val).trim();
  if (!s || s === 'null' || s === 'undefined' || s === '[object Object]') return '';
  return s;
}

function normalizeIndianMobile(raw) {
  if (raw === null || raw === undefined) {
    return { ok: false, mobile: '', masked: '', error: 'Mobile number is required.' };
  }
  const digitsOnly = String(raw).replace(/\D/g, '');
  let candidate = digitsOnly;
  if (candidate.length === 12 && candidate.startsWith('91')) {
    candidate = candidate.slice(2);
  } else if (candidate.length === 11 && candidate.startsWith('0')) {
    candidate = candidate.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(candidate)) {
    return {
      ok: false,
      mobile: '',
      masked: '',
      error: 'Enter a valid 10-digit Indian mobile number starting with 6-9.',
    };
  }
  return {
    ok: true,
    mobile: candidate,
    masked: `+91 ${candidate.slice(0, 2)}XXX-XX${candidate.slice(-3)}`,
    error: '',
  };
}

function buildPartnerAdminIndex({ users = [], contractors = [], suppliers = [] } = {}) {
  const userById = new Map();
  const contractorsByUserId = new Map();
  const contractorByProfileId = new Map();
  const suppliersByUserId = new Map();
  const supplierByProfileId = new Map();

  for (const u of users) {
    if (!u) continue;
    const ids = new Set([normalizeId(u._id), normalizeId(u.id)].filter(Boolean));
    for (const id of ids) userById.set(id, u);
  }

  const pushMulti = (map, key, val) => {
    if (!key) return;
    if (!map.has(key)) map.set(key, []);
    const arr = map.get(key);
    if (!arr.includes(val)) arr.push(val);
  };

  for (const c of contractors) {
    if (!c) continue;
    const uid = normalizeId(c.userId);
    if (uid) pushMulti(contractorsByUserId, uid, c);
    for (const pid of [normalizeId(c.customId), normalizeId(c.id), normalizeId(c._id)].filter(Boolean)) {
      contractorByProfileId.set(pid, c);
    }
  }

  for (const s of suppliers) {
    if (!s) continue;
    const uid = normalizeId(s.userId);
    if (uid) pushMulti(suppliersByUserId, uid, s);
    for (const pid of [normalizeId(s.customId), normalizeId(s.id), normalizeId(s._id)].filter(Boolean)) {
      supplierByProfileId.set(pid, s);
    }
  }

  return {
    userById,
    contractorsByUserId,
    contractorByProfileId,
    suppliersByUserId,
    supplierByProfileId,
  };
}

/**
 * Resolves exact owning user, role profile(s), and owned materials for a KYC application.
 * Returns { status: 'OK' | 'ORPHAN' | 'AMBIGUOUS' | 'MISMATCH', reason, user, contractor, supplier, materials }.
 */
function resolvePartnerOwnership({ kyc, index, materials = [] } = {}) {
  if (!kyc || typeof kyc !== 'object') {
    return { status: 'ORPHAN', reason: 'MISSING_KYC', user: null, contractor: null, supplier: null, materials: [] };
  }

  const kycUserId = normalizeId(kyc.userId);
  if (!kycUserId) {
    return { status: 'ORPHAN', reason: 'MISSING_KYC_USER_ID', user: null, contractor: null, supplier: null, materials: [] };
  }

  const user = index.userById.get(kycUserId) || null;
  if (!user) {
    return { status: 'ORPHAN', reason: 'USER_NOT_FOUND', user: null, contractor: null, supplier: null, materials: [] };
  }

  const userCanonicalId = normalizeId(user._id) || normalizeId(user.id);
  const kycRole = String(kyc.role || '').toUpperCase();
  const userRole = String(user.role || '').toUpperCase();
  if (kycRole && userRole && userRole !== 'ADMIN' && userRole !== kycRole) {
    return { status: 'MISMATCH', reason: `ROLE_MISMATCH_${kycRole}_VS_${userRole}`, user, contractor: null, supplier: null, materials: [] };
  }

  // Resolve Contractor profile strictly via userId or user.contractorId
  let contractor = null;
  const cByUid = index.contractorsByUserId.get(kycUserId) || (userCanonicalId !== kycUserId ? (index.contractorsByUserId.get(userCanonicalId) || []) : []);
  const linkedCid = normalizeId(user.contractorId);
  if (linkedCid && index.contractorByProfileId.has(linkedCid)) {
    const linked = index.contractorByProfileId.get(linkedCid);
    const linkedOwner = normalizeId(linked.userId);
    if (linkedOwner && linkedOwner !== kycUserId && linkedOwner !== userCanonicalId) {
      return { status: 'MISMATCH', reason: 'CONTRACTOR_OWNER_MISMATCH', user, contractor: null, supplier: null, materials: [] };
    }
    contractor = linked;
  } else if (cByUid.length === 1) {
    contractor = cByUid[0];
  } else if (cByUid.length > 1) {
    return { status: 'AMBIGUOUS', reason: 'MULTIPLE_CONTRACTORS_FOR_USER', user, contractor: null, supplier: null, materials: [] };
  }

  // Resolve Supplier profile strictly via userId or user.supplierId
  let supplier = null;
  const sByUid = index.suppliersByUserId.get(kycUserId) || (userCanonicalId !== kycUserId ? (index.suppliersByUserId.get(userCanonicalId) || []) : []);
  const linkedSid = normalizeId(user.supplierId);
  if (linkedSid && index.supplierByProfileId.has(linkedSid)) {
    const linked = index.supplierByProfileId.get(linkedSid);
    const linkedOwner = normalizeId(linked.userId);
    if (linkedOwner && linkedOwner !== kycUserId && linkedOwner !== userCanonicalId) {
      return { status: 'MISMATCH', reason: 'SUPPLIER_OWNER_MISMATCH', user, contractor, supplier: null, materials: [] };
    }
    supplier = linked;
  } else if (sByUid.length === 1) {
    supplier = sByUid[0];
  } else if (sByUid.length > 1) {
    return { status: 'AMBIGUOUS', reason: 'MULTIPLE_SUPPLIERS_FOR_USER', user, contractor, supplier: null, materials: [] };
  }

  // Verify role-profile ownership matches
  if (kycRole === 'CONTRACTOR' && contractor) {
    const cOwner = normalizeId(contractor.userId);
    if (cOwner && cOwner !== kycUserId && cOwner !== userCanonicalId) {
      return { status: 'MISMATCH', reason: 'CONTRACTOR_OWNER_MISMATCH', user, contractor: null, supplier: null, materials: [] };
    }
  }
  if (kycRole === 'VENDOR' && supplier) {
    const sOwner = normalizeId(supplier.userId);
    if (sOwner && sOwner !== kycUserId && sOwner !== userCanonicalId) {
      return { status: 'MISMATCH', reason: 'SUPPLIER_OWNER_MISMATCH', user, contractor: null, supplier: null, materials: [] };
    }
  }

  const supIds = new Set(
    [normalizeId(supplier?.customId), normalizeId(supplier?.id), normalizeId(user.supplierId)].filter(Boolean)
  );
  const vendorIds = new Set(
    [normalizeId(user.vendorId), normalizeId(user.setuId)].filter(Boolean)
  );

  const ownedMaterials = Array.isArray(materials)
    ? materials.filter((m) => {
        if (!m) return false;
        const mOwner = normalizeId(m.ownerUserId);
        if (mOwner) return mOwner === kycUserId || mOwner === userCanonicalId;
        const mSup = normalizeId(m.supplierId);
        if (mSup && supIds.has(mSup)) return true;
        const mVendor = normalizeId(m.vendorId);
        if (mVendor && vendorIds.has(mVendor)) return true;
        return false;
      })
    : [];

  return {
    status: 'OK',
    reason: '',
    user,
    contractor: kycRole === 'VENDOR' ? null : contractor,
    supplier: kycRole === 'CONTRACTOR' ? null : supplier,
    materials: ownedMaterials,
  };
}

/**
 * Returns a verified phone suitable for transactional SMS, or '' if absent/unverified.
 * NEVER falls back to private contactMobile!
 */
function getVerifiedSmsPhone(user) {
  if (!user || typeof user !== 'object') return '';
  if (user.phoneVerified === false) return '';
  const raw = String(user.phone || '').trim();
  if (!raw) return '';
  const res = normalizeIndianMobile(raw);
  return res.ok ? res.mobile : '';
}

module.exports = {
  normalizeId,
  normalizeIndianMobile,
  buildPartnerAdminIndex,
  resolvePartnerOwnership,
  getVerifiedSmsPhone,
};
