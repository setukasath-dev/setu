const crypto = require('crypto');

const ALLOWED_DOC_TYPES = ['AADHAAR', 'PAN', 'DEGREE', 'MARKSHEET', 'RESUME', 'CERTIFICATION', 'PORTFOLIO', 'OTHER'];
const ALLOWED_WORK_MODES = ['DISTRICT', 'STATE', 'PAN_INDIA', 'REMOTE'];
const ACTIVE_OVERLAP_STATUSES = ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'SUBMITTED', 'UNDER_REVIEW', 'REVISION_REQUESTED'];

const ASSESSOR_TRANSITIONS = {
  APPLIED: ['CANCELLED'],
  ASSIGNED: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['SUBMITTED'],
  REVISION_REQUESTED: ['SUBMITTED'],
};

const ADMIN_TRANSITIONS = {
  APPLIED: ['SHORTLISTED', 'ASSIGNED', 'CANCELLED'],
  SHORTLISTED: ['ASSIGNED', 'CANCELLED'],
  ASSIGNED: ['CANCELLED'],
  ACCEPTED: ['CANCELLED'],
  IN_PROGRESS: ['CANCELLED'],
  SUBMITTED: ['UNDER_REVIEW', 'REVISION_REQUESTED', 'COMPLETED', 'CANCELLED'],
  UNDER_REVIEW: ['REVISION_REQUESTED', 'COMPLETED', 'CANCELLED'],
  REVISION_REQUESTED: ['UNDER_REVIEW', 'CANCELLED'],
};

function isValidIsoDate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.trim());
}

function datesOverlap(aStart, aEnd, bStart, bEnd) {
  if (!isValidIsoDate(aStart) || !isValidIsoDate(bStart)) return false;
  const s1 = aStart.trim();
  const e1 = isValidIsoDate(aEnd) && aEnd.trim() >= s1 ? aEnd.trim() : s1;
  const s2 = bStart.trim();
  const e2 = isValidIsoDate(bEnd) && bEnd.trim() >= s2 ? bEnd.trim() : s2;
  return s1 <= e2 && s2 <= e1;
}

const SKILL_ID_LABELS = {
  assessor_skill_nsdc: 'Skill Assessment',
  audit_qci_inspection: 'Quality Audit',
  audit_infra_tpi: 'Civil / TPI Audit',
  research_market_surveyor: 'Field Survey',
  audit_mystery_retail: 'Mystery Audit',
  audit_kyc_bgv: 'KYC Verification',
  audit_agri_crop_check: 'Agri / Stock Audit',
  audit_other: 'General Audit',
  audit_assessment: 'Assessment & Audit',
};

const DOC_TYPE_TITLES = {
  AADHAAR: 'Aadhaar Card',
  PAN: 'PAN Card',
  DEGREE: 'Degree',
  MARKSHEET: 'Marksheet',
  RESUME: 'Resume',
  CERTIFICATION: 'Certificate',
  PORTFOLIO: 'Portfolio',
  OTHER: 'Document',
};

function cleanSkillChips(rawList = []) {
  const seen = new Set();
  const out = [];
  for (const item of Array.isArray(rawList) ? rawList : []) {
    let s = String(item || '').trim();
    if (!s || s === 'SETU पंजीकृत' || s === 'SETU पंजीकृत पार्टनर') continue;
    const mapped = SKILL_ID_LABELS[s.toLowerCase()];
    if (mapped) s = mapped;
    else if (/मान्यता एवं गुणवत्ता|थर्ड-पार्टी क्वालिटी/.test(s)) s = 'Quality Audit';
    else if (/कौशल मूल्यांकन|एनएसडीसी|nsdc|skill assessment/i.test(s)) s = 'Skill Assessment';
    else if (/सिविल,\s*सड़क|tpi|थर्ड-पार्टी इंजीनियरिंग/i.test(s)) s = 'Civil / TPI Audit';
    else if (/मार्केट रिसर्च|फील्ड सर्वेयर|capi/i.test(s)) s = 'Field Survey';
    else if (/मिस्ट्री शॉपिंग|ब्रांड ऑडिट|रिटेल वेरिफायर/i.test(s)) s = 'Mystery Audit';
    else if (/फील्ड kyc|एड्रेस.*वेरिफिकेशन/i.test(s)) s = 'KYC Verification';
    else if (/फसल कटाई|गोदाम स्टॉक|एग्री ऑडिटर/i.test(s)) s = 'Agri / Stock Audit';
    else {
      // Strip verbose trailing parentheticals from legacy saved names
      s = s.replace(/\s*\([^)]{10,}\)\s*$/g, '').trim();
      if (/^[a-z0-9_]+$/i.test(s) && s.includes('_')) continue;
      if (s.length > 42) s = `${s.slice(0, 39).trim()}...`;
    }
    const key = s.toLowerCase();
    if (!s || seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length >= 20) break;
  }
  return out;
}

function maskAadhaarDisplay(raw = '') {
  const s = String(raw || '').replace(/^आधार:\s*/i, '').trim();
  if (!s) return '';
  if (s.includes('XXXX')) return s;
  const d = s.replace(/\D/g, '');
  return d.length >= 4 ? `XXXX-XXXX-${d.slice(-4)}` : 'XXXX';
}

function maskPanDisplay(raw = '') {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return '';
  return s.length >= 4 ? `XXXXXX${s.slice(-4)}` : 'XXXX';
}

function maskBankAccount(raw = '') {
  const d = String(raw || '').replace(/\s+/g, '');
  if (!d) return '';
  return d.length >= 4 ? `XXXX${d.slice(-4)}` : 'XXXX';
}

function maskUpi(raw = '') {
  const s = String(raw || '').trim();
  if (!s || !s.includes('@')) return '';
  const [name, handle] = s.split('@');
  if (!name) return `@${handle}`;
  return `${name.slice(0, 2)}***@${handle}`;
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function resolveEffectiveDocStatus(d) {
  const raw = String(d?.status || 'UPLOADED').toUpperCase();
  if (raw !== 'REJECTED' && isValidIsoDate(d?.expiryDate) && d.expiryDate.trim() < todayIsoDate()) {
    return 'EXPIRED';
  }
  return raw;
}

function detectDocWarnings(docType, fileName, expiryDate) {
  const warnings = [];
  const fn = String(fileName || '').toLowerCase();
  if (isValidIsoDate(expiryDate) && expiryDate.trim() < todayIsoDate()) {
    warnings.push('This document expiry date is in the past. Please upload a valid renewed document.');
  }
  if (docType === 'RESUME' && /\.(png|jpe?g|webp)$/i.test(fn)) {
    warnings.push('Resume uploaded as an image. PDF format is preferred for recruiter/agency review.');
  }
  if ((docType === 'AADHAAR' || docType === 'PAN') && fn.includes('resume')) {
    warnings.push('File name looks like a resume. Confirm you uploaded the correct ID document.');
  }
  if (docType === 'DEGREE' && (fn.includes('aadhaar') || fn.includes('pan'))) {
    warnings.push('File name suggests an ID proof instead of a degree/marksheet.');
  }
  return warnings;
}

function isSafePrivateFileRef(ref = '') {
  const s = String(ref || '').trim();
  if (!s || s.length > 260) return false;
  if (s.includes('..') || s.includes('/') || s.includes('\\')) return false;
  return /^cld_asset:[a-z0-9_-]+$/i.test(s) || /^setu_[a-z0-9_.-]+\.(pdf|jpe?g|png|webp|mp4)$/i.test(s);
}

function computeNetPayable(a) {
  const fee = Math.max(0, Number(a.assessmentFee) || 0);
  const tada = Math.max(0, Number(a.taDaApproved) || 0);
  const deductions = Array.isArray(a.deductions)
    ? a.deductions.reduce((sum, d) => sum + Math.max(0, Number(d?.amount) || 0), 0)
    : 0;
  return Math.max(0, Math.round((fee + tada - deductions) * 100) / 100);
}

function normalizeId(rec) {
  if (!rec) return null;
  const o = typeof rec.toObject === 'function' ? rec.toObject() : { ...rec };
  return { ...o, id: o.customId || o.id || (o._id ? o._id.toString() : '') };
}

function sanitizeAssessorOwnerProfile(c, kycInfo = null) {
  if (!c) return null;
  const o = typeof c.toObject === 'function' ? c.toObject() : { ...c };
  return {
    id: o.customId || o.id || (o._id ? o._id.toString() : ''),
    name: o.name || '',
    category: o.category || '',
    subCategory: o.subCategory || '',
    specialtyHindi: o.specialtyHindi || '',
    avatar: o.avatar || '',
    bio: (() => {
      const b = String(o.bio || '').trim();
      if (/SETU पंजीकृत विशेषज्ञ \/ कारीगर|स्वयं के उपकरण उपलब्ध/.test(b)) {
        return [o.qualification, o.experienceYears > 0 ? `${o.experienceYears} yrs experience` : ''].filter(Boolean).join(' • ') || '';
      }
      return b;
    })(),
    city: o.city || '',
    locality: o.locality || '',
    state: o.state || '',
    preferredWorkScope: o.preferredWorkScope === 'INDIA' ? 'PAN_INDIA' : (o.preferredWorkScope || 'DISTRICT'),
    workModes: Array.isArray(o.workModes) && o.workModes.length > 0 ? o.workModes : [o.preferredWorkScope === 'PAN_INDIA' || o.preferredWorkScope === 'INDIA' ? 'PAN_INDIA' : o.preferredWorkScope === 'STATE' ? 'STATE' : 'DISTRICT'],
    experienceYears: Number(o.experienceYears) || 0,
    available: o.available !== false,
    verified: Boolean(o.verified),
    moderationStatus: o.moderationStatus || (o.verified ? 'APPROVED' : 'PENDING'),
    kycStatus: kycInfo?.status || (o.verified ? 'APPROVED' : o.moderationStatus === 'SUSPENDED' ? 'REJECTED' : 'PENDING'),
    kycReviewerNotes: kycInfo?.reviewerNotes || '',
    kycReviewedAt: kycInfo?.reviewedAt || '',
    kycResubmittedAt: kycInfo?.resubmittedAt || '',
    kycResubmitNote: kycInfo?.resubmitNote || '',
    kycResubmissionCount: Number(kycInfo?.resubmissionCount) || 0,
    rating: Number(o.rating) || 0,
    reviewsCount: Number(o.reviewsCount) || 0,
    jobsCompleted: Number(o.jobsCompleted) || 0,
    qualification: o.qualification || '',
    qualifications: Array.isArray(o.qualifications) ? o.qualifications : [],
    certifications: Array.isArray(o.certifications) ? o.certifications : [],
    sectors: Array.isArray(o.sectors) ? o.sectors : [],
    skills: cleanSkillChips(o.skills),
    projects: o.projects || '',
    workExperience: Array.isArray(o.workExperience) ? o.workExperience : [],
    portfolioPhotos: Array.isArray(o.portfolioPhotos) ? o.portfolioPhotos : [],
    resumeUrl: o.resumeUrl ? 'UPLOADED' : '',
    panMasked: maskPanDisplay(o.panNumber),
    aadhaarMasked: maskAadhaarDisplay(o.aadhaarNumber),
    hasDob: Boolean(o.dob),
    hasBankOrUpi: Boolean(o.bankAccount || o.upiId),
    bankMasked: maskBankAccount(o.bankAccount),
    upiMasked: maskUpi(o.upiId),
    ifscCode: o.ifscCode ? String(o.ifscCode).toUpperCase() : '',
    savedJobIds: Array.isArray(o.savedJobIds) ? o.savedJobIds : [],
    aadhaarConsent: {
      accepted: Boolean(o.aadhaarConsent?.accepted),
      altIdType: o.aadhaarConsent?.altIdType || '',
      acceptedAt: o.aadhaarConsent?.acceptedAt || '',
      version: o.aadhaarConsent?.version || 'v1',
    },
    assessorDocuments: Array.isArray(o.assessorDocuments)
      ? o.assessorDocuments.map((d) => ({
          id: d.id,
          docType: d.docType,
          title: d.title,
          fileName: d.fileName || '',
          status: resolveEffectiveDocStatus(d),
          expiryDate: d.expiryDate || '',
          reviewerNote: d.reviewerNote || '',
          uploadedAt: d.uploadedAt || '',
          hasFile: Boolean(d.fileRef),
          warnings: detectDocWarnings(d.docType, d.fileName, d.expiryDate),
        }))
      : [],
    // Legacy booleans so UI clearly reflects already-uploaded docs from onboarding
    legacyDocs: {
      hasResume: Boolean(o.resumeUrl),
      hasPan: Boolean(o.panDocUrl || o.panNumber),
      hasAadhaar: Boolean(o.aadhaarDocRef || o.aadhaarNumber),
      hasDegree: Boolean(o.degreeMarksheetUrl),
    },
  };
}

function registerAssessorRoutes(app, deps) {
  const {
    getDbStatus,
    models,
    readLocalDb,
    writeLocalDb,
    requireAuth,
    requireRole,
    asStr,
    buildIdQuery,
    emitNotification,
    signPrivateFilePreviewUrl,
    recordAudit,
    feePolicy,
    lookupPartnerKyc,
  } = deps;

  async function isFileRefOwnedByAnotherUser(fileRef, user, ownContractorId) {
    if (!fileRef) return false;
    const uid = String(user?.userId || '');
    const setuId = String(user?.setuId || '');
    const localData = readLocalDb();
    const pf = (localData.privateFiles || []).find((f) => f.privateRef === fileRef || f.filename === fileRef);
    if (pf && pf.ownerId && pf.ownerId !== 'onboarding' && pf.ownerId !== uid && (!setuId || pf.ownerId !== setuId)) {
      return true;
    }
    if (getDbStatus().isMongoConnected) {
      const other = await models.Contractor.findOne({
        customId: { $ne: ownContractorId || '' },
        $or: [
          { resumeUrl: fileRef },
          { panDocUrl: fileRef },
          { aadhaarDocRef: fileRef },
          { degreeMarksheetUrl: fileRef },
          { 'assessorDocuments.fileRef': fileRef },
        ],
      }).lean();
      if (other) return true;
    } else {
      const other = (localData.contractors || []).find(
        (c) =>
          (c.customId || c.id) !== ownContractorId &&
          (c.resumeUrl === fileRef ||
            c.panDocUrl === fileRef ||
            c.aadhaarDocRef === fileRef ||
            c.degreeMarksheetUrl === fileRef ||
            (Array.isArray(c.assessorDocuments) && c.assessorDocuments.some((d) => d.fileRef === fileRef)))
      );
      if (other) return true;
    }
    return false;
  }

  async function findOwnContractor(user) {
    if (!user) return null;
    if (getDbStatus().isMongoConnected) {
      const or = [];
      if (user.contractorId) or.push({ customId: user.contractorId });
      if (user.userId) or.push({ userId: String(user.userId) });
      if (or.length === 0) return null;
      return models.Contractor.findOne({ $or: or });
    }
    const localData = readLocalDb();
    return (localData.contractors || []).find(
      (c) =>
        (user.contractorId && (c.customId === user.contractorId || c.id === user.contractorId)) ||
        (user.userId && String(c.userId || '') === String(user.userId))
    ) || null;
  }

  async function listAssignmentsFor(filter = {}) {
    if (getDbStatus().isMongoConnected && models.AssessorAssignment) {
      const rows = await models.AssessorAssignment.find(filter).sort({ updatedAt: -1, createdAt: -1 }).lean();
      return rows.map(normalizeId);
    }
    const localData = readLocalDb();
    const list = Array.isArray(localData.assessorAssignments) ? localData.assessorAssignments : [];
    return list
      .filter((a) => {
        if (filter.assessorUserId && String(a.assessorUserId) !== String(filter.assessorUserId)) return false;
        if (filter.assessorId && String(a.assessorId) !== String(filter.assessorId)) return false;
        if (filter.jobId && String(a.jobId) !== String(filter.jobId)) return false;
        if (filter.status && a.status !== filter.status) return false;
        return true;
      })
      .map(normalizeId);
  }

  async function findAssignmentById(id) {
    if (getDbStatus().isMongoConnected && models.AssessorAssignment) {
      return models.AssessorAssignment.findOne(buildIdQuery(id));
    }
    const localData = readLocalDb();
    const idx = (localData.assessorAssignments || []).findIndex((a) => a.customId === id || a.id === id);
    return idx >= 0 ? { localData, idx, doc: localData.assessorAssignments[idx] } : null;
  }

  async function hasScheduleOverlap(assessorId, startDate, endDate, excludeId = '') {
    if (!isValidIsoDate(startDate)) return null;
    const rows = await listAssignmentsFor({ assessorId });
    return (
      rows.find(
        (r) =>
          r.id !== excludeId &&
          ACTIVE_OVERLAP_STATUSES.includes(r.status) &&
          datesOverlap(startDate, endDate, r.startDate, r.endDate)
      ) || null
    );
  }

  // 1. Owner Assessor Profile (never leaks Aadhaar, PAN, DOB or private storage paths)
  app.get('/api/assessor/profile', requireAuth, async (req, res) => {
    try {
      const c = await findOwnContractor(req.user);
      if (!c) return res.status(404).json({ error: 'Assessor profile not found.' });
      const kycInfo = typeof lookupPartnerKyc === 'function' ? await lookupPartnerKyc(req.user).catch(() => null) : null;
      return res.json({ success: true, profile: sanitizeAssessorOwnerProfile(c, kycInfo) });
    } catch (err) {
      return res.status(500).json({ error: 'Unable to process request right now. Please try again.' });
    }
  });

  app.put('/api/assessor/profile', requireAuth, async (req, res) => {
    try {
      const b = req.body || {};
      const isMongo = getDbStatus().isMongoConnected;
      const localData = isMongo ? null : readLocalDb();
      let c = null;
      if (isMongo) {
        c = await findOwnContractor(req.user);
      } else {
        c = (localData.contractors || []).find(
          (item) =>
            (req.user.contractorId && (item.customId === req.user.contractorId || item.id === req.user.contractorId)) ||
            (req.user.userId && String(item.userId || '') === String(req.user.userId))
        );
      }
      if (!c) return res.status(404).json({ error: 'Assessor profile not found.' });

      if (typeof b.name === 'string' && b.name.trim().length >= 2) {
        c.name = asStr(b.name.trim(), 100);
        if (isMongo && models.User && req.user.userId && /^[a-f0-9]{24}$/i.test(String(req.user.userId))) {
          await models.User.updateOne({ _id: req.user.userId }, { $set: { name: c.name } }).catch(() => {});
        }
      }
      if (typeof b.avatar === 'string' && b.avatar.trim()) {
        const av = b.avatar.trim();
        if (/^https:\/\//i.test(av) || av.startsWith('/uploads/public/')) {
          c.avatar = asStr(av, 350);
          if (isMongo && models.User && req.user.userId && /^[a-f0-9]{24}$/i.test(String(req.user.userId))) {
            await models.User.updateOne({ _id: req.user.userId }, { $set: { avatarUrl: c.avatar } }).catch(() => {});
          }
        }
      }
      if (typeof b.accountHolderName === 'string') c.accountHolderName = asStr(b.accountHolderName, 100).trim();
      if (typeof b.bankAccount === 'string' && b.bankAccount.trim()) {
        const acct = b.bankAccount.replace(/\s+/g, '');
        if (!/^\d{9,18}$/.test(acct)) {
          return res.status(400).json({ error: 'Enter a valid bank account number (9–18 digits).' });
        }
        c.bankAccount = acct;
      }
      if (typeof b.ifscCode === 'string' && b.ifscCode.trim()) {
        const ifsc = b.ifscCode.trim().toUpperCase();
        if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
          return res.status(400).json({ error: 'Enter a valid 11-character IFSC code (e.g. SBIN0001234).' });
        }
        c.ifscCode = ifsc;
      }
      if (typeof b.upiId === 'string' && b.upiId.trim()) {
        const upi = b.upiId.trim();
        if (!/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(upi)) {
          return res.status(400).json({ error: 'Enter a valid UPI ID (e.g. name@upi).' });
        }
        c.upiId = upi;
      }
      if (typeof b.bio === 'string') c.bio = asStr(b.bio, 600).trim();
      if (typeof b.city === 'string') c.city = asStr(b.city, 60).trim();
      if (typeof b.locality === 'string') c.locality = asStr(b.locality, 80).trim();
      if (typeof b.state === 'string') c.state = asStr(b.state, 60).trim();
      if (typeof b.available === 'boolean') c.available = b.available;
      if (typeof b.qualification === 'string') c.qualification = asStr(b.qualification, 180).trim();
      if (typeof b.projects === 'string') c.projects = asStr(b.projects, 1000).trim();
      if (b.experienceYears !== undefined && b.experienceYears !== '') {
        const exp = Number(b.experienceYears);
        if (!Number.isFinite(exp) || exp < 0 || exp > 60) {
          return res.status(400).json({ error: 'Experience years must be between 0 and 60.' });
        }
        c.experienceYears = Math.round(exp);
      }
      if (typeof b.preferredWorkScope === 'string') {
        const scope = b.preferredWorkScope.toUpperCase().trim();
        if (['CITY', 'DISTRICT', 'STATE', 'INDIA', 'PAN_INDIA', 'REMOTE'].includes(scope)) {
          c.preferredWorkScope = scope;
        }
      }
      if (Array.isArray(b.workModes)) {
        c.workModes = Array.from(
          new Set(
            b.workModes
              .map((m) => String(m || '').toUpperCase().trim())
              .filter((m) => ALLOWED_WORK_MODES.includes(m))
          )
        );
      }
      if (Array.isArray(b.sectors)) {
        c.sectors = Array.from(new Set(b.sectors.slice(0, 15).map((s) => asStr(String(s || ''), 60).trim()).filter(Boolean)));
      }
      if (Array.isArray(b.skills)) {
        c.skills = cleanSkillChips(b.skills.slice(0, 30).map((s) => asStr(String(s || ''), 120).trim()));
      }
      if (Array.isArray(b.qualifications)) {
        c.qualifications = b.qualifications
          .slice(0, 12)
          .filter((q) => q && typeof q.degree === 'string' && q.degree.trim().length >= 2)
          .map((q, i) => ({
            id: asStr(q.id || `qual_${Date.now()}_${i}`, 50),
            degree: asStr(q.degree, 100).trim(),
            institution: asStr(q.institution || '', 120).trim(),
            year: asStr(q.year || '', 10).trim(),
            specialization: asStr(q.specialization || '', 100).trim(),
          }));
      }
      if (Array.isArray(b.certifications)) {
        c.certifications = b.certifications
          .slice(0, 15)
          .filter((ct) => ct && typeof ct.name === 'string' && ct.name.trim().length >= 2)
          .map((ct, i) => ({
            id: asStr(ct.id || `cert_${Date.now()}_${i}`, 50),
            name: asStr(ct.name, 120).trim(),
            issuer: asStr(ct.issuer || '', 100).trim(),
            certNumber: asStr(ct.certNumber || '', 60).trim(),
            expiryDate: isValidIsoDate(ct.expiryDate) ? ct.expiryDate.trim() : '',
          }));
      }
      if (Array.isArray(b.workExperience)) {
        c.workExperience = b.workExperience
          .slice(0, 20)
          .filter((w) => w && typeof w.projectTitle === 'string' && w.projectTitle.trim().length >= 2)
          .map((w, i) => ({
            id: asStr(w.id || `exp_${Date.now()}_${i}`, 50),
            projectTitle: asStr(w.projectTitle, 140).trim(),
            organization: asStr(w.organization || '', 120).trim(),
            sector: asStr(w.sector || '', 60).trim(),
            role: asStr(w.role || '', 80).trim(),
            duration: asStr(w.duration || '', 60).trim(),
            summary: asStr(w.summary || '', 400).trim(),
          }));
      }
      // Consent & alternative ID preference (lawful necessity transparency)
      if (b.aadhaarConsent && typeof b.aadhaarConsent === 'object') {
        const altAllowed = ['', 'MASKED_AADHAAR', 'PAN', 'PASSPORT', 'DRIVING_LICENCE', 'VOTER_ID'];
        const altIdType = altAllowed.includes(String(b.aadhaarConsent.altIdType || '').toUpperCase())
          ? String(b.aadhaarConsent.altIdType || '').toUpperCase()
          : '';
        c.aadhaarConsent = {
          accepted: Boolean(b.aadhaarConsent.accepted),
          altIdType,
          acceptedAt: b.aadhaarConsent.accepted ? new Date().toISOString() : '',
          version: 'v1',
        };
      }
      // Documents: Assessors can add/replace docs, NEVER self-verify status, and cross-account fileRefs are blocked!
      let uploadWarnings = [];
      if (b.newDocument && typeof b.newDocument === 'object') {
        const nd = b.newDocument;
        const docType = String(nd.docType || 'OTHER').toUpperCase();
        const fileRef = asStr(nd.fileRef || '', 260).trim();
        const fileName = asStr(nd.fileName || '', 140).trim();
        if (!ALLOWED_DOC_TYPES.includes(docType) || !fileRef) {
          return res.status(400).json({ error: 'Valid document type and uploaded file reference are required.' });
        }
        if (!isSafePrivateFileRef(fileRef)) {
          return res.status(400).json({ error: 'Invalid private document reference.' });
        }
        const ownCid = c.customId || c.id || (c._id ? c._id.toString() : '');
        if (await isFileRefOwnedByAnotherUser(fileRef, req.user, ownCid)) {
          return res.status(403).json({ error: 'Cross-account document reference rejected.' });
        }
        const cleanTitle = asStr(nd.title || '', 120).trim() || DOC_TYPE_TITLES[docType] || 'Document';
        const cleanExp = isValidIsoDate(nd.expiryDate) ? nd.expiryDate.trim() : '';
        uploadWarnings = detectDocWarnings(docType, fileName, cleanExp);
        if (!Array.isArray(c.assessorDocuments)) c.assessorDocuments = [];
        const dupIdx = fileName
          ? c.assessorDocuments.findIndex(
              (d) =>
                d.docType === docType &&
                String(d.fileName || '').toLowerCase() === fileName.toLowerCase() &&
                d.status !== 'VERIFIED'
            )
          : -1;
        const entry = {
          id: dupIdx >= 0 ? c.assessorDocuments[dupIdx].id : `doc_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
          docType,
          title: cleanTitle,
          fileRef,
          fileName,
          status: 'PENDING',
          expiryDate: cleanExp,
          reviewerNote: '',
          uploadedAt: new Date().toISOString(),
        };
        if (dupIdx >= 0) {
          c.assessorDocuments[dupIdx] = entry;
        } else {
          c.assessorDocuments.unshift(entry);
          c.assessorDocuments = c.assessorDocuments.slice(0, 30);
        }
        if (docType === 'RESUME') c.resumeUrl = fileRef;
        if (docType === 'PAN') c.panDocUrl = fileRef;
        if (docType === 'AADHAAR') c.aadhaarDocRef = fileRef;
        if (docType === 'DEGREE' || docType === 'MARKSHEET') c.degreeMarksheetUrl = fileRef;
        if (typeof recordAudit === 'function') {
          await recordAudit(req.user, 'ASSESSOR_DOCUMENT_UPLOADED', 'DOCUMENT', entry.id, { docType, status: 'PENDING' }).catch(() => {});
        }
      }

      if (isMongo) {
        await c.save();
      } else {
        writeLocalDb(localData);
      }

      const kycInfo = typeof lookupPartnerKyc === 'function' ? await lookupPartnerKyc(req.user).catch(() => null) : null;
      return res.json({ success: true, profile: sanitizeAssessorOwnerProfile(c, kycInfo), warnings: uploadWarnings });
    } catch (err) {
      return res.status(500).json({ error: 'Unable to process request right now. Please try again.' });
    }
  });

  // 1b. Delete own unverified Assessor document (audit trail protects VERIFIED docs)
  app.delete('/api/assessor/profile/documents/:docId', requireAuth, async (req, res) => {
    try {
      const isMongo = getDbStatus().isMongoConnected;
      const localData = isMongo ? null : readLocalDb();
      const c = isMongo
        ? await findOwnContractor(req.user)
        : (localData.contractors || []).find(
            (item) =>
              (req.user.contractorId && (item.customId === req.user.contractorId || item.id === req.user.contractorId)) ||
              (req.user.userId && String(item.userId || '') === String(req.user.userId))
          );
      if (!c) return res.status(404).json({ error: 'Assessor profile not found.' });
      const idx = (c.assessorDocuments || []).findIndex((d) => d.id === req.params.docId);
      if (idx < 0) return res.status(404).json({ error: 'Document not found.' });
      if (c.assessorDocuments[idx].status === 'VERIFIED') {
        return res.status(400).json({ error: 'Verified documents cannot be deleted.' });
      }
      const removed = c.assessorDocuments[idx];
      c.assessorDocuments.splice(idx, 1);
      if (removed?.fileRef) {
        if (c.resumeUrl === removed.fileRef) c.resumeUrl = '';
        if (c.panDocUrl === removed.fileRef) c.panDocUrl = '';
        if (c.aadhaarDocRef === removed.fileRef) c.aadhaarDocRef = '';
        if (c.degreeMarksheetUrl === removed.fileRef) c.degreeMarksheetUrl = '';
      }
      if (isMongo) await c.save();
      else writeLocalDb(localData);
      if (typeof recordAudit === 'function') {
        await recordAudit(req.user, 'ASSESSOR_DOCUMENT_DELETED', 'DOCUMENT', req.params.docId, { docType: removed?.docType }).catch(() => {});
      }
      const kycInfo = typeof lookupPartnerKyc === 'function' ? await lookupPartnerKyc(req.user).catch(() => null) : null;
      return res.json({ success: true, profile: sanitizeAssessorOwnerProfile(c, kycInfo) });
    } catch (err) {
      return res.status(500).json({ error: 'Unable to process request right now. Please try again.' });
    }
  });

  // 1c. Replace / Resubmit unverified, rejected, or expired document
  app.put('/api/assessor/profile/documents/:docId', requireAuth, async (req, res) => {
    try {
      const b = req.body || {};
      const fileRef = asStr(b.fileRef || '', 260).trim();
      const fileName = asStr(b.fileName || '', 140).trim();
      if (!isSafePrivateFileRef(fileRef)) {
        return res.status(400).json({ error: 'Valid uploaded file reference is required.' });
      }
      const isMongo = getDbStatus().isMongoConnected;
      const localData = isMongo ? null : readLocalDb();
      const c = isMongo
        ? await findOwnContractor(req.user)
        : (localData.contractors || []).find(
            (item) =>
              (req.user.contractorId && (item.customId === req.user.contractorId || item.id === req.user.contractorId)) ||
              (req.user.userId && String(item.userId || '') === String(req.user.userId))
          );
      if (!c) return res.status(404).json({ error: 'Assessor profile not found.' });
      const ownCid = c.customId || c.id || (c._id ? c._id.toString() : '');
      if (await isFileRefOwnedByAnotherUser(fileRef, req.user, ownCid)) {
        return res.status(403).json({ error: 'Cross-account document reference rejected.' });
      }
      const doc = (c.assessorDocuments || []).find((d) => d.id === req.params.docId);
      if (!doc) return res.status(404).json({ error: 'Document not found.' });
      if (doc.status === 'VERIFIED' && resolveEffectiveDocStatus(doc) !== 'EXPIRED') {
        return res.status(400).json({ error: 'Active verified documents cannot be replaced directly. Upload a new document entry instead.' });
      }
      const cleanExp = isValidIsoDate(b.expiryDate) ? b.expiryDate.trim() : doc.expiryDate || '';
      doc.fileRef = fileRef;
      doc.fileName = fileName || doc.fileName;
      doc.expiryDate = cleanExp;
      doc.status = 'PENDING';
      doc.reviewerNote = '';
      doc.uploadedAt = new Date().toISOString();
      if (doc.docType === 'RESUME') c.resumeUrl = fileRef;
      if (doc.docType === 'PAN') c.panDocUrl = fileRef;
      if (doc.docType === 'AADHAAR') c.aadhaarDocRef = fileRef;
      if (doc.docType === 'DEGREE' || doc.docType === 'MARKSHEET') c.degreeMarksheetUrl = fileRef;
      if (isMongo) await c.save();
      else writeLocalDb(localData);
      if (typeof recordAudit === 'function') {
        await recordAudit(req.user, 'ASSESSOR_DOCUMENT_REPLACED', 'DOCUMENT', doc.id, { docType: doc.docType }).catch(() => {});
      }
      const kycInfo = typeof lookupPartnerKyc === 'function' ? await lookupPartnerKyc(req.user).catch(() => null) : null;
      return res.json({
        success: true,
        profile: sanitizeAssessorOwnerProfile(c, kycInfo),
        warnings: detectDocWarnings(doc.docType, doc.fileName, cleanExp),
      });
    } catch (err) {
      return res.status(500).json({ error: 'Unable to process request right now. Please try again.' });
    }
  });

  // 1d. Generate short-lived (5 min) HMAC-signed temporary preview URL (never exposes raw JWT or Cloudinary secrets!)
  app.get('/api/assessor/profile/documents/:docId/preview', requireAuth, async (req, res) => {
    try {
      const c = await findOwnContractor(req.user);
      if (!c) return res.status(404).json({ error: 'Assessor profile not found.' });
      const doc = (c.assessorDocuments || []).find((d) => d.id === req.params.docId);
      if (!doc || !doc.fileRef) return res.status(404).json({ error: 'Document not found.' });
      if (typeof signPrivateFilePreviewUrl !== 'function') {
        return res.status(503).json({ error: 'Signed preview service unavailable.' });
      }
      const signed = signPrivateFilePreviewUrl(doc.fileRef, req.user.userId, 300);
      if (typeof recordAudit === 'function') {
        await recordAudit(req.user, 'ASSESSOR_DOCUMENT_PREVIEW_URL', 'DOCUMENT', doc.id, { docType: doc.docType }).catch(() => {});
      }
      return res.json({ success: true, previewUrl: signed.url, expiresAt: signed.expiresAt, fileName: doc.fileName || doc.title });
    } catch (err) {
      return res.status(500).json({ error: 'Unable to process request right now. Please try again.' });
    }
  });

  // 1e. Saved / Bookmarked Jobs Toggle (persisted per Assessor)
  app.post('/api/assessor/saved-jobs/toggle', requireAuth, async (req, res) => {
    try {
      const jobId = asStr(req.body?.jobId || '', 80).trim();
      if (!jobId) return res.status(400).json({ error: 'Job ID is required.' });
      const isMongo = getDbStatus().isMongoConnected;
      const localData = isMongo ? null : readLocalDb();
      const c = isMongo
        ? await findOwnContractor(req.user)
        : (localData.contractors || []).find(
            (item) =>
              (req.user.contractorId && (item.customId === req.user.contractorId || item.id === req.user.contractorId)) ||
              (req.user.userId && String(item.userId || '') === String(req.user.userId))
          );
      if (!c) return res.status(404).json({ error: 'Assessor profile not found.' });
      const list = Array.isArray(c.savedJobIds) ? [...c.savedJobIds] : [];
      const exists = list.includes(jobId);
      const next = exists ? list.filter((x) => x !== jobId) : [jobId, ...list].slice(0, 60);
      c.savedJobIds = next;
      if (isMongo) await c.save();
      else writeLocalDb(localData);
      return res.json({ success: true, saved: !exists, savedJobIds: next });
    } catch (err) {
      return res.status(500).json({ error: 'Unable to process request right now. Please try again.' });
    }
  });

  // 2. List Assignments (strict owner isolation; ADMIN sees all)
  async function enrichAssignmentsForAdmin(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return [];
    const cids = [...new Set(rows.map((r) => String(r.assessorId || '')).filter(Boolean))];
    const uids = [...new Set(rows.map((r) => String(r.assessorUserId || '')).filter(Boolean))];
    let contractors = [];
    let users = [];
    if (getDbStatus().isMongoConnected) {
      const mongoose = require('mongoose');
      const validUids = uids.filter((id) => mongoose.Types.ObjectId.isValid(id));
      [contractors, users] = await Promise.all([
        cids.length ? models.Contractor.find({ customId: { $in: cids } }).select('customId userId name city state locality qualification experienceYears sectors skills verified contactMobile phone').lean() : [],
        validUids.length ? models.User.find({ _id: { $in: validUids } }).select('_id name phone contactMobile email kycVerified').lean() : [],
      ]);
    } else {
      const localData = readLocalDb();
      contractors = (localData.contractors || []).filter((c) => cids.includes(String(c.customId || c.id || '')));
      users = (localData.users || []).filter((u) => uids.includes(String(u._id || u.id || '')));
    }
    const cMap = new Map(contractors.map((c) => [String(c.customId || c.id), c]));
    const uMap = new Map(users.map((u) => [String(u._id || u.id), u]));
    return rows.map((r) => {
      const c = cMap.get(String(r.assessorId || '')) || {};
      const u = uMap.get(String(r.assessorUserId || c.userId || '')) || {};
      const rawPhone = String(u.contactMobile || u.phone || c.contactMobile || c.phone || '').replace(/\D/g, '').slice(-10);
      return {
        ...r,
        netPayable: computeNetPayable(r),
        // Safe Admin-only contact card (NEVER exposes full Aadhaar/PAN/bank/doc file paths!)
        assessorContact: {
          phone: rawPhone,
          email: String(u.email || ''),
          city: String(c.city || r.city || ''),
          state: String(c.state || r.state || ''),
          qualification: String(c.qualification || ''),
          experienceYears: Number(c.experienceYears) || 0,
          sectors: Array.isArray(c.sectors) ? c.sectors : [],
          skills: Array.isArray(c.skills) ? c.skills : [],
          kycVerified: Boolean(c.verified || u.kycVerified),
        },
      };
    });
  }

  function csvSafeCell(val) {
    let s = String(val ?? '').replace(/\r?\n/g, ' ').trim();
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  }

  app.get('/api/assessor/assignments', requireAuth, async (req, res) => {
    try {
      const isAdmin = String(req.user.role || '').toUpperCase() === 'ADMIN';
      if (isAdmin) {
        const filter = {};
        if (req.query.status) filter.status = String(req.query.status).toUpperCase();
        if (req.query.jobId) filter.jobId = String(req.query.jobId);
        const rows = await listAssignmentsFor(filter);
        const enriched = await enrichAssignmentsForAdmin(rows);
        return res.json({ success: true, data: enriched });
      }
      const c = await findOwnContractor(req.user);
      if (!c) return res.json({ success: true, data: [] });
      const cid = c.customId || c.id || (c._id ? c._id.toString() : '');
      const rows = await listAssignmentsFor({ assessorId: cid });
      return res.json({ success: true, data: rows.map((r) => ({ ...r, netPayable: computeNetPayable(r) })) });
    } catch (err) {
      return res.status(500).json({ error: 'Unable to process request right now. Please try again.' });
    }
  });

  // 2b. Admin 1-Click Excel (UTF-8 BOM CSV) Export of Assessor Job Applicants — zero Aadhaar/PAN leak!
  app.get('/api/admin/assessor/assignments/export', requireAuth, requireRole('ADMIN'), async (req, res) => {
    try {
      const filter = {};
      if (req.query.status && req.query.status !== 'ALL') filter.status = String(req.query.status).toUpperCase();
      if (req.query.jobId && req.query.jobId !== 'ALL') filter.jobId = String(req.query.jobId);
      const rows = await listAssignmentsFor(filter);
      const enriched = await enrichAssignmentsForAdmin(rows);

      const headers = [
        'Assignment ID',
        'Job Title',
        'Applicant Name',
        'Phone / WhatsApp',
        'Email',
        'City',
        'State',
        'Qualification',
        'Experience (Yrs)',
        'Sectors',
        'Skills',
        'KYC Status',
        'Status',
        'Proposed Fee (INR)',
        'Assessment Fee (INR)',
        'TA/DA Claimed (INR)',
        'Net Payable (INR)',
        'Payment Status',
        'UTR / Ref',
        'Application Note',
        'Applied Date',
      ];
      const csvLines = [headers.map(csvSafeCell).join(',')];
      for (const r of enriched) {
        const ct = r.assessorContact || {};
        csvLines.push([
          r.id,
          r.jobTitle,
          r.assessorName,
          ct.phone ? `+91 ${ct.phone}` : '',
          ct.email || '',
          ct.city || '',
          ct.state || '',
          ct.qualification || '',
          ct.experienceYears || 0,
          (ct.sectors || []).join(' | '),
          (ct.skills || []).join(' | '),
          ct.kycVerified ? 'VERIFIED' : 'PENDING/UNVERIFIED',
          r.status,
          r.proposedFee ?? '',
          r.assessmentFee ?? 0,
          r.taDaClaimed ?? 0,
          r.netPayable ?? 0,
          r.paymentStatus || 'NOT_DUE',
          r.paymentVerificationRef || '',
          r.applicationNote || '',
          r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-IN') : '',
        ].map(csvSafeCell).join(','));
      }

      if (typeof recordAudit === 'function') {
        await recordAudit(req.user, 'ASSESSOR_CSV_EXPORTED', 'ASSIGNMENT', filter.jobId || 'ALL', { count: enriched.length }).catch(() => {});
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="setu-assessor-applicants-${new Date().toISOString().slice(0, 10)}.csv"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      // UTF-8 BOM guarantees Hindi/Devanagari opens cleanly in Microsoft Excel & Google Sheets
      return res.send('\uFEFF' + csvLines.join('\r\n'));
    } catch (err) {
      console.error('[AssessorCsvExport]', err?.message);
      return res.status(500).json({ error: 'Unable to export Excel file right now.' });
    }
  });

  // 3. Apply for an Assessor Job (snapshots terms upfront & prevents duplicate/overlapping active jobs)
  app.post('/api/assessor/assignments/apply', requireAuth, async (req, res) => {
    try {
      const b = req.body || {};
      const jobId = asStr(b.jobId || '', 80).trim();
      if (!jobId) return res.status(400).json({ error: 'Job ID is required.' });

      const c = await findOwnContractor(req.user);
      if (!c) return res.status(403).json({ error: 'Complete Assessor profile before applying.' });
      const assessorId = c.customId || c.id || (c._id ? c._id.toString() : '');

      let job = null;
      if (getDbStatus().isMongoConnected && models.JobPost) {
        job = await models.JobPost.findOne(buildIdQuery(jobId)).lean();
      } else {
        const localData = readLocalDb();
        job = (localData.jobPosts || []).find((j) => j.customId === jobId || j.id === jobId) || null;
      }
      if (!job) return res.status(404).json({ error: 'Job not found.' });
      if (job.moderationStatus !== 'APPROVED' || job.status !== 'OPEN') {
        return res.status(400).json({ error: 'This assignment is no longer accepting applications.' });
      }

      const existing = await listAssignmentsFor({ assessorId, jobId: job.customId || job.id });
      if (existing.some((x) => x.status !== 'CANCELLED')) {
        return res.status(409).json({ error: 'You have already applied for this assignment.' });
      }

      const overlap = await hasScheduleOverlap(assessorId, job.startDate, job.endDate);
      if (overlap) {
        return res.status(409).json({
          error: `Schedule overlap with "${overlap.jobTitle}" (${overlap.startDate}${overlap.endDate ? ` to ${overlap.endDate}` : ''}).`,
          conflictId: overlap.id,
        });
      }

      const nowIso = new Date().toISOString();
      const customId = `asg_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
      const record = {
        customId,
        jobId: job.customId || job.id,
        jobTitle: asStr(job.title || 'Assessment Assignment', 160),
        clientName: asStr(job.posterCompany || job.customerName || 'SETU', 120),
        sector: asStr(job.sector || job.category || 'audit_assessment', 60),
        assignmentType: asStr(job.assignmentType || 'FIELD_AUDIT', 40),
        workMode: ALLOWED_WORK_MODES.includes(String(job.workMode || '').toUpperCase())
          ? String(job.workMode).toUpperCase()
          : 'DISTRICT',
        city: asStr(job.city || '', 60),
        state: asStr(job.state || '', 60),
        location: [job.locality, job.city, job.state].filter(Boolean).join(', ') || job.city || 'India',
        startDate: isValidIsoDate(job.startDate) ? job.startDate : '',
        endDate: isValidIsoDate(job.endDate) ? job.endDate : '',
        assessorId,
        assessorUserId: String(req.user.userId || req.user.setuId || ''),
        assessorName: asStr(c.name || req.user.name || '', 120),
        status: 'APPLIED',
        assessmentFee: Math.max(0, Number(job.assessmentFee ?? job.budget) || 0),
        taDaPolicy: asStr(job.taDaPolicy || '', 240),
        taDaClaimed: 0,
        taDaApproved: 0,
        travelRequired: Boolean(job.travelRequired),
        accommodationProvided: Boolean(job.accommodationProvided),
        paymentTerms: asStr(job.paymentTerms || '', 240),
        assignmentScope: asStr(job.assignmentScope || job.description || '', 800),
        deductions: [],
        applicationNote: asStr(b.applicationNote || '', 600).trim(),
        proposedFee:
          b.proposedFee !== undefined && b.proposedFee !== null && String(b.proposedFee).trim() !== '' && Number(b.proposedFee) > 0
            ? Math.round(Number(b.proposedFee))
            : null,
        checkIn: null,
        checkOut: null,
        evidence: [],
        reportSummary: '',
        reportFileRef: '',
        reportFileName: '',
        revisionNotes: '',
        paymentStatus: 'NOT_DUE',
        paymentRail: 'MANUAL_VERIFICATION',
        timeline: [
          {
            status: 'APPLIED',
            label: 'Application Submitted',
            note: asStr(b.applicationNote || '', 200),
            actorRole: 'ASSESSOR',
            actorId: String(req.user.userId || ''),
            timestamp: nowIso,
          },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (getDbStatus().isMongoConnected && models.AssessorAssignment) {
        await models.AssessorAssignment.create(record);
      } else {
        const localData = readLocalDb();
        if (!Array.isArray(localData.assessorAssignments)) localData.assessorAssignments = [];
        localData.assessorAssignments.unshift({ id: customId, ...record });
        writeLocalDb(localData);
      }

      if (typeof emitNotification === 'function') {
        await emitNotification(
          { getDbStatus, models, readLocalDb, writeLocalDb },
          {
            type: 'NEW_ASSESSOR_APPLICATION',
            title: `Assessor Applied: ${record.jobTitle}`,
            message: `${record.assessorName} applied`,
            targetRole: 'ADMIN',
            meta: { assignmentId: customId, jobId: record.jobId },
          }
        ).catch(() => {});
      }

      return res.json({ success: true, assignment: { id: customId, ...record, netPayable: computeNetPayable(record) } });
    } catch (err) {
      return res.status(500).json({ error: 'Unable to process request right now. Please try again.' });
    }
  });

  // 4. Lifecycle Transition (Strict Role + State Machine + Overlap Check + Geo Check-in/Out)
  app.post('/api/assessor/assignments/:id/transition', requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const b = req.body || {};
      const nextStatus = String(b.status || '').toUpperCase().trim();
      if (!nextStatus) return res.status(400).json({ error: 'Target status is required.' });

      const isAdmin = String(req.user.role || '').toUpperCase() === 'ADMIN';
      const found = await findAssignmentById(id);
      if (!found) return res.status(404).json({ error: 'Assignment not found.' });

      const isMongo = getDbStatus().isMongoConnected && Boolean(models.AssessorAssignment);
      const a = isMongo ? found : found.doc;
      if (!isAdmin && String(a.assessorUserId) !== String(req.user.userId)) {
        return res.status(403).json({ error: 'Not authorized to update this assignment.' });
      }

      const table = isAdmin ? ADMIN_TRANSITIONS : ASSESSOR_TRANSITIONS;
      const allowedNext = table[a.status] || [];
      if (!allowedNext.includes(nextStatus)) {
        return res.status(400).json({ error: `Cannot move assignment from ${a.status} to ${nextStatus}.` });
      }

      // Prevent overlapping assignments when assigning or accepting
      if (['ASSIGNED', 'ACCEPTED'].includes(nextStatus)) {
        const conflict = await hasScheduleOverlap(a.assessorId, a.startDate, a.endDate, a.customId || a.id);
        if (conflict) {
          return res.status(409).json({
            error: `Overlapping assignment detected with "${conflict.jobTitle}" (${conflict.startDate}).`,
            conflictId: conflict.id,
          });
        }
      }

      const nowIso = new Date().toISOString();
      if (nextStatus === 'IN_PROGRESS') {
        const lat = Number(b.checkIn?.lat);
        const lng = Number(b.checkIn?.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
          return res.status(400).json({ error: 'Valid GPS check-in coordinates are required to start.' });
        }
        a.checkIn = {
          lat,
          lng,
          accuracyMeters: Number.isFinite(Number(b.checkIn?.accuracyMeters)) ? Number(b.checkIn.accuracyMeters) : null,
          address: asStr(b.checkIn?.address || '', 180),
          timestamp: nowIso,
        };
      }

      if (nextStatus === 'SUBMITTED') {
        const summary = asStr(b.reportSummary || a.reportSummary || '', 2000).trim();
        if (summary.length < 10) {
          return res.status(400).json({ error: 'Assessment report summary (min 10 chars) is required.' });
        }
        a.reportSummary = summary;
        if (b.reportFileRef) {
          a.reportFileRef = asStr(b.reportFileRef, 260).trim();
          a.reportFileName = asStr(b.reportFileName || 'report.pdf', 140).trim();
        }
        if (b.checkOut && Number.isFinite(Number(b.checkOut.lat)) && Number.isFinite(Number(b.checkOut.lng))) {
          a.checkOut = {
            lat: Number(b.checkOut.lat),
            lng: Number(b.checkOut.lng),
            accuracyMeters: Number.isFinite(Number(b.checkOut?.accuracyMeters)) ? Number(b.checkOut.accuracyMeters) : null,
            address: asStr(b.checkOut?.address || '', 180),
            timestamp: nowIso,
          };
        }
        a.submittedAt = nowIso;
      }

      if (nextStatus === 'REVISION_REQUESTED') {
        const rn = asStr(b.note || b.revisionNotes || '', 800).trim();
        if (!rn) return res.status(400).json({ error: 'Revision instructions are required.' });
        a.revisionNotes = rn;
      }

      if (nextStatus === 'CANCELLED') {
        const cancelReason = asStr(b.cancellationReason || b.note || '', 400).trim();
        if (b.requireReason && cancelReason.length < 5) {
          return res.status(400).json({ error: 'Cancellation reason (min 5 chars) is required.' });
        }
        if (cancelReason) a.cancellationReason = cancelReason;
      }

      if (nextStatus === 'COMPLETED') {
        a.completedAt = nowIso;
        // Move to PENDING_APPROVAL — payment NEVER auto-releases!
        if (a.paymentStatus === 'NOT_DUE') {
          a.paymentStatus = 'PENDING_APPROVAL';
        }
      }

      a.status = nextStatus;
      a.updatedAt = nowIso;
      if (!Array.isArray(a.timeline)) a.timeline = [];
      a.timeline.push({
        status: nextStatus,
        label: asStr(b.label || nextStatus.replace(/_/g, ' '), 80),
        note: asStr(b.note || '', 300),
        actorRole: isAdmin ? 'ADMIN' : 'ASSESSOR',
        actorId: String(req.user.userId || ''),
        timestamp: nowIso,
      });

      if (isMongo) {
        await a.save();
      } else {
        writeLocalDb(found.localData);
      }

      const norm = normalizeId(a);
      return res.json({ success: true, assignment: { ...norm, netPayable: computeNetPayable(norm) } });
    } catch (err) {
      return res.status(500).json({ error: 'Unable to process request right now. Please try again.' });
    }
  });

  // 5. Upload Geo-tagged Evidence / Receipt
  app.post('/api/assessor/assignments/:id/evidence', requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const b = req.body || {};
      const fileRef = asStr(b.fileRef || '', 260).trim();
      if (!fileRef || !isSafePrivateFileRef(fileRef)) return res.status(400).json({ error: 'Valid uploaded file reference is required.' });
      const found = await findAssignmentById(id);
      if (!found) return res.status(404).json({ error: 'Assignment not found.' });
      const isMongo = getDbStatus().isMongoConnected && Boolean(models.AssessorAssignment);
      const a = isMongo ? found : found.doc;
      const isAdmin = String(req.user.role || '').toUpperCase() === 'ADMIN';
      if (!isAdmin && String(a.assessorUserId) !== String(req.user.userId)) {
        return res.status(403).json({ error: 'Not authorized.' });
      }
      if (a.status === 'CANCELLED') {
        return res.status(400).json({ error: 'Cannot upload evidence to a cancelled assignment.' });
      }
      if (!isAdmin && (await isFileRefOwnedByAnotherUser(fileRef, req.user, a.assessorId))) {
        return res.status(403).json({ error: 'Cross-account evidence reference rejected.' });
      }
      const kind = ['PHOTO', 'PDF', 'REPORT', 'RECEIPT', 'OTHER'].includes(String(b.kind || '').toUpperCase())
        ? String(b.kind).toUpperCase()
        : 'PHOTO';
      const item = {
        id: `ev_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        fileRef,
        fileName: asStr(b.fileName || '', 140),
        label: asStr(b.label || kind, 100),
        kind,
        lat: Number.isFinite(Number(b.lat)) ? Number(b.lat) : null,
        lng: Number.isFinite(Number(b.lng)) ? Number(b.lng) : null,
        uploadedAt: new Date().toISOString(),
      };
      if (!Array.isArray(a.evidence)) a.evidence = [];
      a.evidence.unshift(item);
      a.evidence = a.evidence.slice(0, 40);
      a.updatedAt = new Date().toISOString();
      if (isMongo) await a.save();
      else writeLocalDb(found.localData);
      const norm = normalizeId(a);
      return res.json({ success: true, assignment: { ...norm, netPayable: computeNetPayable(norm) } });
    } catch (err) {
      return res.status(500).json({ error: 'Unable to process request right now. Please try again.' });
    }
  });

  // 6. Submit TA/DA Reimbursement Claim
  app.post('/api/assessor/assignments/:id/tada-claim', requireAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const amount = Number(req.body?.amount);
      if (!Number.isFinite(amount) || amount < 0 || amount > 200000) {
        return res.status(400).json({ error: 'Enter a valid TA/DA amount.' });
      }
      const found = await findAssignmentById(id);
      if (!found) return res.status(404).json({ error: 'Assignment not found.' });
      const isMongo = getDbStatus().isMongoConnected && Boolean(models.AssessorAssignment);
      const a = isMongo ? found : found.doc;
      if (String(a.assessorUserId) !== String(req.user.userId)) {
        return res.status(403).json({ error: 'Not authorized.' });
      }
      a.taDaClaimed = Math.round(amount);
      a.updatedAt = new Date().toISOString();
      if (!Array.isArray(a.timeline)) a.timeline = [];
      a.timeline.push({
        status: a.status,
        label: 'TA/DA Claim Submitted',
        note: `₹${Math.round(amount)} ${asStr(req.body?.note || '', 160)}`.trim(),
        actorRole: 'ASSESSOR',
        actorId: String(req.user.userId || ''),
        timestamp: a.updatedAt,
      });
      if (isMongo) await a.save();
      else writeLocalDb(found.localData);
      const norm = normalizeId(a);
      return res.json({ success: true, assignment: { ...norm, netPayable: computeNetPayable(norm) } });
    } catch (err) {
      return res.status(500).json({ error: 'Unable to process request right now. Please try again.' });
    }
  });

  // 6b. Raise Assignment Dispute (owner-only, non-destructive audit trail)
  app.post('/api/assessor/assignments/:id/dispute', requireAuth, async (req, res) => {
    try {
      const reason = asStr(req.body?.reason || '', 800).trim();
      if (reason.length < 10) {
        return res.status(400).json({ error: 'Describe the issue in at least 10 characters.' });
      }
      const found = await findAssignmentById(req.params.id);
      if (!found) return res.status(404).json({ error: 'Assignment not found.' });
      const isMongo = getDbStatus().isMongoConnected && Boolean(models.AssessorAssignment);
      const a = isMongo ? found : found.doc;
      if (String(a.assessorUserId) !== String(req.user.userId)) {
        return res.status(403).json({ error: 'Not authorized.' });
      }
      const nowIso = new Date().toISOString();
      a.dispute = { status: 'OPEN', reason, raisedAt: nowIso, resolvedAt: '', resolutionNote: '' };
      a.updatedAt = nowIso;
      if (!Array.isArray(a.timeline)) a.timeline = [];
      a.timeline.push({
        status: a.status,
        label: 'Dispute Raised',
        note: reason.slice(0, 240),
        actorRole: 'ASSESSOR',
        actorId: String(req.user.userId || ''),
        timestamp: nowIso,
      });
      if (isMongo) await a.save();
      else writeLocalDb(found.localData);
      if (typeof recordAudit === 'function') {
        await recordAudit(req.user, 'ASSESSOR_DISPUTE_RAISED', 'ASSIGNMENT', normalizeId(a).id, { status: a.status }).catch(() => {});
      }
      const norm = normalizeId(a);
      return res.json({ success: true, assignment: { ...norm, netPayable: computeNetPayable(norm) } });
    } catch (err) {
      return res.status(500).json({ error: 'Unable to process request right now. Please try again.' });
    }
  });

  // 7. Authorized Admin Payment Verification (STRICTLY rejects OTP-only release & prevents duplicate payouts!)
  app.post('/api/assessor/assignments/:id/payment-verify', requireAuth, requireRole('ADMIN'), async (req, res) => {
    try {
      const b = req.body || {};
      if (b.otp && !b.paymentVerificationRef) {
        return res.status(400).json({ error: 'OTP-only payment release is prohibited. Authorized Admin approval and payment verification reference are required.' });
      }
      const nextPayStatus = String(b.paymentStatus || '').toUpperCase().trim();
      if (!['PENDING_APPROVAL', 'APPROVED', 'VERIFIED_DISBURSED', 'REJECTED', 'ON_HOLD'].includes(nextPayStatus)) {
        return res.status(400).json({ error: 'Invalid payment status.' });
      }
      const ref = asStr(b.paymentVerificationRef || '', 120).trim();
      if (nextPayStatus === 'VERIFIED_DISBURSED' && ref.length < 4) {
        return res.status(400).json({ error: 'Verified payment reference / UTR is required to mark disbursed.' });
      }

      const found = await findAssignmentById(req.params.id);
      if (!found) return res.status(404).json({ error: 'Assignment not found.' });
      const isMongo = getDbStatus().isMongoConnected && Boolean(models.AssessorAssignment);
      const a = isMongo ? found : found.doc;
      const idemKey = asStr(b.idempotencyKey || req.headers['x-idempotency-key'] || '', 120).trim();
      if (idemKey && a.paymentIdempotencyKey === idemKey) {
        const normReplay = normalizeId(a);
        return res.json({ success: true, idempotentReplay: true, assignment: { ...normReplay, netPayable: computeNetPayable(normReplay) } });
      }
      if (a.paymentStatus === 'VERIFIED_DISBURSED' && nextPayStatus === 'VERIFIED_DISBURSED' && a.paymentVerificationRef && ref !== a.paymentVerificationRef) {
        return res.status(409).json({
          code: 'DUPLICATE_PAYOUT',
          error: 'Assignment is already marked VERIFIED_DISBURSED with a different UTR reference.',
        });
      }
      if (nextPayStatus === 'VERIFIED_DISBURSED' && a.status !== 'COMPLETED') {
        return res.status(400).json({ error: 'Assignment must be COMPLETED before marking payment disbursed.' });
      }
      if (idemKey) a.paymentIdempotencyKey = idemKey;

      const nowIso = new Date().toISOString();
      if (b.taDaApproved !== undefined) {
        const val = Number(b.taDaApproved);
        if (!Number.isFinite(val) || val < 0) return res.status(400).json({ error: 'Invalid TA/DA approved amount.' });
        a.taDaApproved = Math.round(val);
      }
      if (Array.isArray(b.deductions)) {
        a.deductions = b.deductions
          .slice(0, 10)
          .filter((d) => d && d.label && Number(d.amount) >= 0)
          .map((d) => ({ label: asStr(d.label, 80).trim(), amount: Math.round(Number(d.amount)) }));
      }
      a.paymentStatus = nextPayStatus;
      a.paymentVerificationRef = ref || a.paymentVerificationRef || '';
      a.paymentNote = asStr(b.paymentNote || '', 300).trim();
      if (nextPayStatus === 'APPROVED') {
        a.paymentApprovedBy = String(req.user.userId || 'ADMIN');
        a.paymentApprovedAt = nowIso;
      }
      if (nextPayStatus === 'VERIFIED_DISBURSED') {
        a.paymentVerifiedAt = nowIso;
        if (!a.paymentApprovedAt) {
          a.paymentApprovedBy = String(req.user.userId || 'ADMIN');
          a.paymentApprovedAt = nowIso;
        }
      }
      a.updatedAt = nowIso;
      if (!Array.isArray(a.timeline)) a.timeline = [];
      a.timeline.push({
        status: a.status,
        label: `Payment: ${nextPayStatus.replace(/_/g, ' ')}`,
        note: ref ? `Ref: ${ref}` : a.paymentNote,
        actorRole: 'ADMIN',
        actorId: String(req.user.userId || ''),
        timestamp: nowIso,
      });

      if (isMongo) await a.save();
      else writeLocalDb(found.localData);
      const norm = normalizeId(a);
      return res.json({ success: true, assignment: { ...norm, netPayable: computeNetPayable(norm) } });
    } catch (err) {
      return res.status(500).json({ error: 'Unable to process request right now. Please try again.' });
    }
  });

  // 8. Admin Document Verification Status (UPLOADED | PENDING | VERIFIED | REJECTED | EXPIRED)
  app.post('/api/admin/assessor/:contractorId/documents/:docId/status', requireAuth, requireRole('ADMIN'), async (req, res) => {
    try {
      const nextDocStatus = String(req.body?.status || '').toUpperCase().trim();
      if (!['UPLOADED', 'PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED'].includes(nextDocStatus)) {
        return res.status(400).json({ error: 'Invalid document status.' });
      }
      const isMongo = getDbStatus().isMongoConnected;
      const localData = isMongo ? null : readLocalDb();
      const c = isMongo
        ? await models.Contractor.findOne(buildIdQuery(req.params.contractorId))
        : (localData.contractors || []).find((x) => x.customId === req.params.contractorId || x.id === req.params.contractorId);
      if (!c) return res.status(404).json({ error: 'Assessor not found.' });
      const doc = (c.assessorDocuments || []).find((d) => d.id === req.params.docId);
      if (!doc) return res.status(404).json({ error: 'Document not found.' });
      doc.status = nextDocStatus;
      doc.reviewerNote = asStr(req.body?.reviewerNote || '', 240).trim();
      if (isMongo) await c.save();
      else writeLocalDb(localData);
      return res.json({ success: true, document: doc });
    } catch (err) {
      return res.status(500).json({ error: 'Unable to process request right now. Please try again.' });
    }
  });

  // 9. Payments Ledger Summary (strictly computed from real persisted assignments — NO fake escrow/wallet!)
  app.get('/api/assessor/payments', requireAuth, async (req, res) => {
    try {
      const c = await findOwnContractor(req.user);
      if (!c) {
        return res.json({
          success: true,
          gatewayIntegrated: false,
          gatewayNotice: 'Settlements require authorized Admin approval & bank/UTR verification. Live gateway payout is not yet active.',
          summary: { totalEarned: 0, pendingSettlement: 0, reimbursementsClaimed: 0, reimbursementsApproved: 0, totalDeductions: 0 },
          transactions: [],
        });
      }
      const cid = c.customId || c.id || (c._id ? c._id.toString() : '');
      const rows = await listAssignmentsFor({ assessorId: cid });
      let totalEarned = 0;
      let pendingSettlement = 0;
      let reimbursementsClaimed = 0;
      let reimbursementsApproved = 0;
      let totalDeductions = 0;

      const transactions = rows
        .filter((r) => ['COMPLETED', 'UNDER_REVIEW', 'SUBMITTED'].includes(r.status) || r.paymentStatus !== 'NOT_DUE')
        .map((r) => {
          const ded = Array.isArray(r.deductions)
            ? r.deductions.reduce((s, d) => s + Math.max(0, Number(d?.amount) || 0), 0)
            : 0;
          const net = computeNetPayable(r);
          reimbursementsClaimed += Math.max(0, Number(r.taDaClaimed) || 0);
          reimbursementsApproved += Math.max(0, Number(r.taDaApproved) || 0);
          totalDeductions += ded;
          if (r.paymentStatus === 'VERIFIED_DISBURSED') totalEarned += net;
          else if (['PENDING_APPROVAL', 'APPROVED', 'ON_HOLD'].includes(r.paymentStatus) || r.status === 'COMPLETED') {
            pendingSettlement += net;
          }
          return {
            assignmentId: r.id,
            jobTitle: r.jobTitle,
            clientName: r.clientName,
            assignmentStatus: r.status,
            assessmentFee: Math.max(0, Number(r.assessmentFee) || 0),
            taDaClaimed: Math.max(0, Number(r.taDaClaimed) || 0),
            taDaApproved: Math.max(0, Number(r.taDaApproved) || 0),
            deductions: Array.isArray(r.deductions) ? r.deductions : [],
            deductionsTotal: ded,
            netPayable: net,
            paymentStatus: r.paymentStatus,
            paymentRail: r.paymentRail || 'MANUAL_VERIFICATION',
            paymentVerificationRef: r.paymentVerificationRef || '',
            paymentApprovedAt: r.paymentApprovedAt || '',
            paymentVerifiedAt: r.paymentVerifiedAt || '',
            completedAt: r.completedAt || '',
          };
        });

      return res.json({
        success: true,
        gatewayIntegrated: false,
        gatewayNotice: 'Settlements require authorized Admin approval & bank/UTR verification. Live gateway payout is not yet active.',
        feePolicy: feePolicy || null,
        summary: {
          totalEarned: Math.round(totalEarned),
          pendingSettlement: Math.round(pendingSettlement),
          reimbursementsClaimed: Math.round(reimbursementsClaimed),
          reimbursementsApproved: Math.round(reimbursementsApproved),
          totalDeductions: Math.round(totalDeductions),
        },
        transactions,
      });
    } catch (err) {
      return res.status(500).json({ error: 'Unable to process request right now. Please try again.' });
    }
  });
}

module.exports = { registerAssessorRoutes, datesOverlap, computeNetPayable, cleanSkillChips };
