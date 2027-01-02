import { JobPostItem } from '../../data/mockData';
import { Language } from '../../i18n/translations';

export type AssessorTabId = 'DASHBOARD' | 'MARKETPLACE' | 'ASSIGNMENTS' | 'PAYMENTS' | 'PROFILE';

export type AssignmentStatus =
  | 'APPLIED'
  | 'SHORTLISTED'
  | 'ASSIGNED'
  | 'ACCEPTED'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'REVISION_REQUESTED'
  | 'COMPLETED'
  | 'CANCELLED';

export type DocStatus = 'UPLOADED' | 'PENDING' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';
export type WorkMode = 'DISTRICT' | 'STATE' | 'PAN_INDIA' | 'REMOTE';

export interface AssessorQualification {
  id: string;
  degree: string;
  institution: string;
  year: string;
  specialization: string;
}

export interface AssessorCertification {
  id: string;
  name: string;
  issuer: string;
  certNumber: string;
  expiryDate: string;
}

export interface AssessorWorkExperience {
  id: string;
  projectTitle: string;
  organization: string;
  sector: string;
  role: string;
  duration: string;
  summary: string;
}

export interface AssessorDocumentItem {
  id: string;
  docType: 'AADHAAR' | 'PAN' | 'DEGREE' | 'MARKSHEET' | 'RESUME' | 'CERTIFICATION' | 'PORTFOLIO' | 'OTHER';
  title: string;
  fileName: string;
  status: DocStatus;
  expiryDate: string;
  reviewerNote: string;
  uploadedAt: string;
  hasFile: boolean;
}

export interface AssessorOwnerProfile {
  id: string;
  name: string;
  category: string;
  subCategory: string;
  specialtyHindi: string;
  avatar: string;
  bio: string;
  city: string;
  locality: string;
  state: string;
  preferredWorkScope: string;
  workModes: string[];
  experienceYears: number;
  available: boolean;
  verified: boolean;
  moderationStatus: string;
  kycStatus?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'NOT_SUBMITTED';
  kycReviewerNotes?: string;
  kycReviewedAt?: string;
  kycResubmittedAt?: string;
  kycResubmitNote?: string;
  kycResubmissionCount?: number;
  rating: number;
  reviewsCount: number;
  jobsCompleted: number;
  qualification: string;
  qualifications: AssessorQualification[];
  certifications: AssessorCertification[];
  sectors: string[];
  skills: string[];
  projects: string;
  workExperience: AssessorWorkExperience[];
  portfolioPhotos: { id: string; title: string; imageUrl: string; date?: string }[];
  resumeUrl: string;
  panMasked: string;
  aadhaarMasked: string;
  hasDob: boolean;
  hasBankOrUpi: boolean;
  bankMasked?: string;
  upiMasked?: string;
  ifscCode?: string;
  savedJobIds?: string[];
  aadhaarConsent?: {
    accepted: boolean;
    altIdType: string;
    acceptedAt: string;
    version: string;
  };
  assessorDocuments: (AssessorDocumentItem & { warnings?: string[] })[];
  legacyDocs: {
    hasResume: boolean;
    hasPan: boolean;
    hasAadhaar: boolean;
    hasDegree: boolean;
  };
}

export interface AssessorAssignment {
  id: string;
  customId?: string;
  jobId: string;
  jobTitle: string;
  clientName: string;
  sector: string;
  assignmentType: string;
  workMode: WorkMode;
  city: string;
  state: string;
  location: string;
  startDate: string;
  endDate: string;
  assessorId: string;
  assessorName: string;
  status: AssignmentStatus;
  assessmentFee: number;
  taDaPolicy: string;
  taDaClaimed: number;
  taDaApproved: number;
  travelRequired: boolean;
  accommodationProvided: boolean;
  paymentTerms: string;
  assignmentScope: string;
  deductions: { label: string; amount: number }[];
  netPayable: number;
  applicationNote: string;
  proposedFee: number | null;
  checkIn: { lat: number; lng: number; address?: string; timestamp: string } | null;
  checkOut: { lat: number; lng: number; address?: string; timestamp: string } | null;
  evidence: { id: string; fileRef: string; fileName: string; label: string; kind: string; lat?: number | null; lng?: number | null; uploadedAt: string }[];
  reportSummary: string;
  reportFileRef: string;
  reportFileName: string;
  revisionNotes: string;
  submittedAt: string;
  completedAt: string;
  paymentStatus: 'NOT_DUE' | 'PENDING_APPROVAL' | 'APPROVED' | 'VERIFIED_DISBURSED' | 'REJECTED' | 'ON_HOLD';
  paymentRail: string;
  paymentVerificationRef: string;
  paymentApprovedAt: string;
  paymentVerifiedAt: string;
  cancellationReason?: string;
  dispute?: {
    status: 'NONE' | 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED';
    reason: string;
    raisedAt: string;
    resolvedAt: string;
    resolutionNote: string;
  };
  timeline: { status: string; label: string; note?: string; actorRole: string; timestamp: string }[];
}

export interface AssessorPaymentsData {
  gatewayIntegrated: boolean;
  gatewayNotice: string;
  feePolicy?: {
    version: string;
    policyConfirmed: boolean;
    scopeStatus?: string;
    introFreeDays?: number;
    proposedPostTrialPercent?: number;
    proposedPostTrialCapInr?: number;
    chargedDuringPreview?: number;
    summaryHi?: string;
    summaryEn?: string;
    summaryHg?: string;
  } | null;
  summary: {
    totalEarned: number;
    pendingSettlement: number;
    reimbursementsClaimed: number;
    reimbursementsApproved: number;
    totalDeductions: number;
  };
  transactions: {
    assignmentId: string;
    jobTitle: string;
    clientName: string;
    assignmentStatus: AssignmentStatus;
    assessmentFee: number;
    taDaClaimed: number;
    taDaApproved: number;
    deductions: { label: string; amount: number }[];
    deductionsTotal: number;
    netPayable: number;
    paymentStatus: string;
    paymentRail: string;
    paymentVerificationRef: string;
    paymentApprovedAt: string;
    paymentVerifiedAt: string;
    completedAt: string;
  }[];
}

export interface AssessorPalette {
  navy: string;
  navySoft: string;
  indigo: string;
  indigoSoft: string;
  indigoBorder: string;
  white: string;
  bg: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  success: string;
  successBg: string;
  warning: string;
  warningBg: string;
  danger: string;
  dangerBg: string;
  info: string;
  infoBg: string;
  isDark?: boolean;
}

export const ASSESSOR_PALETTE: AssessorPalette = {
  navy: '#0F172A',
  navySoft: '#1E293B',
  indigo: '#4F46E5',
  indigoSoft: '#EEF2FF',
  indigoBorder: '#C7D2FE',
  white: '#FFFFFF',
  bg: '#F8FAFC',
  surfaceAlt: '#F1F5F9',
  border: '#E2E8F0',
  text: '#0F172A',
  textMuted: '#64748B',
  success: '#047857',
  successBg: '#ECFDF5',
  warning: '#B45309',
  warningBg: '#FFFBEB',
  danger: '#B91C1C',
  dangerBg: '#FEF2F2',
  info: '#1D4ED8',
  infoBg: '#EFF6FF',
  isDark: false,
};

export function getAssessorPalette(isDark: boolean): AssessorPalette {
  if (!isDark) return ASSESSOR_PALETTE;
  return {
    navy: '#F1F5F9',
    navySoft: '#1E293B',
    indigo: '#818CF8',
    indigoSoft: 'rgba(99,102,241,0.18)',
    indigoBorder: 'rgba(129,140,248,0.36)',
    white: '#151F32',
    bg: '#0B1120',
    surfaceAlt: '#1E293B',
    border: 'rgba(148,163,184,0.18)',
    text: '#F1F5F9',
    textMuted: '#94A3B8',
    success: '#34D399',
    successBg: 'rgba(16,185,129,0.16)',
    warning: '#FBBF24',
    warningBg: 'rgba(245,158,11,0.16)',
    danger: '#F87171',
    dangerBg: 'rgba(239,68,68,0.16)',
    info: '#60A5FA',
    infoBg: 'rgba(59,130,246,0.16)',
    isDark: true,
  };
}

export function trAssessor(language: Language | string | undefined, hi: string, en: string, hg?: string): string {
  if (language === 'hi') return hi;
  if (language === 'hinglish') return hg || en;
  return en;
}

export const SUGGESTED_ASSESSOR_SKILLS = [
  'Skill Assessment',
  'Quality Audit',
  'TPI Inspection',
  'Field Survey',
  'Mystery Audit',
  'KYC Verification',
  'Stock Audit',
  'Data Collection',
  'Report Writing',
  'GPS Verification',
];

export const DOC_TYPE_OPTIONS: { id: AssessorDocumentItem['docType']; en: string; hi: string }[] = [
  { id: 'RESUME', en: 'Resume', hi: 'रिज्यूमे' },
  { id: 'AADHAAR', en: 'Aadhaar', hi: 'आधार' },
  { id: 'PAN', en: 'PAN', hi: 'पैन' },
  { id: 'DEGREE', en: 'Degree', hi: 'डिग्री' },
  { id: 'MARKSHEET', en: 'Marksheet', hi: 'मार्कशीट' },
  { id: 'CERTIFICATION', en: 'Certificate', hi: 'प्रमाणपत्र' },
  { id: 'PORTFOLIO', en: 'Portfolio', hi: 'पोर्टफोलियो' },
];

export function docTypeDisplay(docType: string, isHi: boolean): string {
  const m = DOC_TYPE_OPTIONS.find((x) => x.id === String(docType || '').toUpperCase());
  return m ? (isHi ? m.hi : m.en) : isHi ? 'दस्तावेज़' : 'Document';
}

export function cleanMaskedId(raw = ''): string {
  return String(raw || '').replace(/^आधार:\s*/i, '').replace(/^PAN:\s*/i, '').trim();
}

export function cleanAssessorBio(raw = '', qualification = '', experienceYears = 0): string {
  const b = String(raw || '').trim();
  if (/SETU पंजीकृत विशेषज्ञ \/ कारीगर|स्वयं के उपकरण उपलब्ध/.test(b)) {
    return [qualification, experienceYears > 0 ? `${experienceYears} yrs experience` : ''].filter(Boolean).join(' • ') || '';
  }
  return b;
}

export function cleanAssessorSkills(raw: string[] = []): string[] {
  const map: Record<string, string> = {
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
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    let s = String(item || '').trim();
    if (!s || s === 'SETU पंजीकृत' || s === 'SETU पंजीकृत पार्टनर') continue;
    if (map[s.toLowerCase()]) s = map[s.toLowerCase()];
    else if (/मान्यता एवं गुणवत्ता|थर्ड-पार्टी क्वालिटी/.test(s)) s = 'Quality Audit';
    else if (/कौशल मूल्यांकन|एनएसडीसी|nsdc|skill assessment/i.test(s)) s = 'Skill Assessment';
    else if (/सिविल,\s*सड़क|tpi|थर्ड-पार्टी इंजीनियरिंग/i.test(s)) s = 'Civil / TPI Audit';
    else if (/मार्केट रिसर्च|फील्ड सर्वेयर|capi/i.test(s)) s = 'Field Survey';
    else if (/मिस्ट्री शॉपिंग|ब्रांड ऑडिट|रिटेल वेरिफायर/i.test(s)) s = 'Mystery Audit';
    else if (/फील्ड kyc|एड्रेस.*वेरिफिकेशन/i.test(s)) s = 'KYC Verification';
    else if (/फसल कटाई|गोदाम स्टॉक|एग्री ऑडिटर/i.test(s)) s = 'Agri / Stock Audit';
    else {
      s = s.replace(/\s*\([^)]{10,}\)\s*$/g, '').trim();
      if (/^[a-z0-9_]+$/i.test(s) && s.includes('_')) continue;
      if (s.length > 36) s = `${s.slice(0, 33).trim()}...`;
    }
    const k = s.toLowerCase();
    if (!s || seen.has(k)) continue;
    seen.add(k);
    out.push(s);
  }
  return out;
}

export const ASSESSOR_SECTORS = [
  'Skill Development',
  'Education & Accreditation',
  'Civil & Infrastructure',
  'Retail & Mystery Audit',
  'Banking & KYC',
  'Agriculture & Warehouse',
  'Healthcare & Safety',
  'Corporate & ESG',
];

export const ASSIGNMENT_TYPES = [
  { id: 'SKILL_ASSESSMENT', en: 'Skill Assessment', hi: 'कौशल मूल्यांकन' },
  { id: 'QUALITY_AUDIT', en: 'Quality Audit', hi: 'गुणवत्ता ऑडिट' },
  { id: 'TPI_INSPECTION', en: 'Site / TPI Inspection', hi: 'साइट निरीक्षण' },
  { id: 'FIELD_SURVEY', en: 'Field Survey', hi: 'फील्ड सर्वे' },
  { id: 'MYSTERY_AUDIT', en: 'Mystery Audit', hi: 'मिस्ट्री ऑडिट' },
  { id: 'KYC_VERIFICATION', en: 'KYC Verification', hi: 'KYC सत्यापन' },
];

export function statusMeta(status: string, isHi: boolean): { label: string; color: string; bg: string } {
  const map: Record<string, { en: string; hi: string; color: string; bg: string }> = {
    APPLIED: { en: 'Applied', hi: 'आवेदित', color: '#1D4ED8', bg: '#EFF6FF' },
    SHORTLISTED: { en: 'Shortlisted', hi: 'शॉर्टलिस्ट', color: '#6D28D9', bg: '#F5F3FF' },
    ASSIGNED: { en: 'Assigned', hi: 'आवंटित', color: '#4F46E5', bg: '#EEF2FF' },
    ACCEPTED: { en: 'Accepted', hi: 'स्वीकृत', color: '#0369A1', bg: '#E0F2FE' },
    IN_PROGRESS: { en: 'In Progress', hi: 'प्रगति पर', color: '#B45309', bg: '#FFFBEB' },
    SUBMITTED: { en: 'Submitted', hi: 'जमा', color: '#4338CA', bg: '#EEF2FF' },
    UNDER_REVIEW: { en: 'Under Review', hi: 'समीक्षाधीन', color: '#9333EA', bg: '#FAF5FF' },
    REVISION_REQUESTED: { en: 'Revision Needed', hi: 'संशोधन आवश्यक', color: '#C2410C', bg: '#FFF7ED' },
    COMPLETED: { en: 'Completed', hi: 'पूर्ण', color: '#047857', bg: '#ECFDF5' },
    CANCELLED: { en: 'Cancelled', hi: 'रद्द', color: '#B91C1C', bg: '#FEF2F2' },
    UPLOADED: { en: 'Uploaded', hi: 'अपलोड किया गया', color: '#1D4ED8', bg: '#EFF6FF' },
    PENDING: { en: 'Pending', hi: 'लंबित', color: '#B45309', bg: '#FFFBEB' },
    VERIFIED: { en: 'Verified', hi: 'सत्यापित', color: '#047857', bg: '#ECFDF5' },
    REJECTED: { en: 'Rejected', hi: 'अस्वीकृत', color: '#B91C1C', bg: '#FEF2F2' },
    EXPIRED: { en: 'Expired', hi: 'समाप्त', color: '#64748B', bg: '#F1F5F9' },
    NOT_DUE: { en: 'Not Due', hi: 'देय नहीं', color: '#64748B', bg: '#F1F5F9' },
    PENDING_APPROVAL: { en: 'Pending Approval', hi: 'स्वीकृति लंबित', color: '#B45309', bg: '#FFFBEB' },
    APPROVED: { en: 'Approved', hi: 'स्वीकृत', color: '#1D4ED8', bg: '#EFF6FF' },
    VERIFIED_DISBURSED: { en: 'Verified & Paid', hi: 'सत्यापित भुगतान', color: '#047857', bg: '#ECFDF5' },
    ON_HOLD: { en: 'On Hold', hi: 'रोक पर', color: '#C2410C', bg: '#FFF7ED' },
  };
  const m = map[status] || { en: status.replace(/_/g, ' '), hi: status, color: '#475569', bg: '#F1F5F9' };
  return { label: isHi ? m.hi : m.en, color: m.color, bg: m.bg };
}

export function workModeLabel(mode: string, isHi: boolean): string {
  const k = String(mode || '').toUpperCase();
  if (k === 'PAN_INDIA' || k === 'INDIA') return isHi ? 'पूरे भारत में' : 'PAN India';
  if (k === 'STATE') return isHi ? 'राज्य स्तर' : 'State-wide';
  if (k === 'REMOTE') return isHi ? 'रिमोट / ऑनलाइन' : 'Remote';
  return isHi ? 'जिला स्तर' : 'District Only';
}

export function displayAssessorName(raw = ''): string {
  return String(raw || '').replace(/\s*\([^)]*\)\s*$/g, '').trim() || String(raw || '').trim();
}

export function formatDegreeLabel(raw = ''): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const map: Record<string, string> = {
    bca: 'BCA', mca: 'MCA', bba: 'BBA', mba: 'MBA', btech: 'B.Tech', 'b.tech': 'B.Tech',
    mtech: 'M.Tech', 'm.tech': 'M.Tech', bsc: 'B.Sc', 'b.sc': 'B.Sc', msc: 'M.Sc', 'm.sc': 'M.Sc',
    bcom: 'B.Com', 'b.com': 'B.Com', mcom: 'M.Com', 'm.com': 'M.Com', 'm com': 'M.Com', 'b com': 'B.Com',
    ba: 'BA', ma: 'MA', llb: 'LLB', llm: 'LLM', phd: 'Ph.D', iti: 'ITI', be: 'B.E.', me: 'M.E.',
  };
  const key = s.toLowerCase().replace(/\s+/g, ' ');
  if (map[key]) return map[key];
  return s.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

export function displayCityLabel(raw = '', isHi = false): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (isHi) return s;
  const hiToEn: Record<string, string> = {
    'भोपाल': 'Bhopal', 'इंदौर': 'Indore', 'सीहोर': 'Sehore', 'जबलपुर': 'Jabalpur',
    'ग्वालियर': 'Gwalior', 'उज्जैन': 'Ujjain', 'दिल्ली': 'Delhi', 'मुंबई': 'Mumbai',
    'पुणे': 'Pune', 'जयपुर': 'Jaipur', 'लखनऊ': 'Lucknow', 'नागपुर': 'Nagpur',
    'अहमदाबाद': 'Ahmedabad', 'सूरत': 'Surat', 'बेंगलुरु': 'Bengaluru', 'हैदराबाद': 'Hyderabad',
    'पटना': 'Patna', 'रायपुर': 'Raipur', 'मध्य प्रदेश': 'Madhya Pradesh',
  };
  return hiToEn[s] || s;
}

export function humanRoleActorLabel(role = '', isHi = false): string {
  const r = String(role || '').toUpperCase();
  if (r === 'ASSESSOR' || r === 'CONTRACTOR') return isHi ? 'आप' : 'You';
  if (r === 'ADMIN') return isHi ? 'एडमिन' : 'Admin';
  if (r === 'CLIENT' || r === 'CUSTOMER') return isHi ? 'क्लाइंट' : 'Client';
  return isHi ? 'सिस्टम' : 'System';
}

export function cleanNotificationLine(raw = ''): string {
  return String(raw || '')
    .replace(/\baudit_assessment\b/gi, 'Audit & Assessment')
    .replace(/\bturnkey_contractor\b/gi, 'Turnkey Agency')
    .replace(/\bskilled_worker\b/gi, 'Specialist')
    .replace(/\bPAN_INDIA\b/g, 'PAN India');
}

export type ProfileSubTab = 'OVERVIEW' | 'EXPERIENCE' | 'DOCUMENTS';

export interface ProfileChecklistItem {
  id: string;
  ok: boolean;
  label: string;
  labelHi: string;
  labelHg: string;
  section: ProfileSubTab;
}

export function getProfileChecklist(p: AssessorOwnerProfile | null): ProfileChecklistItem[] {
  if (!p) return [];
  return [
    { id: 'basic', ok: Boolean(p.name && p.city), label: 'Name & City', labelHi: 'नाम और शहर', labelHg: 'Naam aur City', section: 'OVERVIEW' },
    { id: 'photo', ok: Boolean(p.avatar && /^https:\/\//i.test(p.avatar)), label: 'Profile Photo', labelHi: 'प्रोफाइल फोटो', labelHg: 'Profile Photo', section: 'OVERVIEW' },
    { id: 'sectors', ok: p.sectors.length > 0, label: 'Work Sectors', labelHi: 'कार्य सेक्टर', labelHg: 'Sectors', section: 'OVERVIEW' },
    { id: 'skills', ok: p.skills.length > 0, label: 'Skills', labelHi: 'कौशल', labelHg: 'Skills', section: 'OVERVIEW' },
    { id: 'payout', ok: p.hasBankOrUpi, label: 'Bank / UPI', labelHi: 'बैंक / UPI', labelHg: 'Bank / UPI', section: 'OVERVIEW' },
    { id: 'qual', ok: Boolean(p.qualification || p.qualifications.length > 0), label: 'Education', labelHi: 'शिक्षा / डिग्री', labelHg: 'Education', section: 'EXPERIENCE' },
    { id: 'exp', ok: p.experienceYears > 0 || p.workExperience.length > 0, label: 'Experience', labelHi: 'कार्य अनुभव', labelHg: 'Experience', section: 'EXPERIENCE' },
    { id: 'resume', ok: Boolean(p.legacyDocs.hasResume || p.assessorDocuments.some((d) => d.docType === 'RESUME')), label: 'Resume (CV)', labelHi: 'रिज्यूमे', labelHg: 'Resume', section: 'DOCUMENTS' },
    { id: 'id_proof', ok: Boolean(p.legacyDocs.hasAadhaar || p.legacyDocs.hasPan || p.assessorDocuments.some((d) => d.docType === 'AADHAAR' || d.docType === 'PAN')), label: 'ID Proof', labelHi: 'पहचान पत्र', labelHg: 'ID Proof', section: 'DOCUMENTS' },
    { id: 'degree_doc', ok: Boolean(p.legacyDocs.hasDegree || p.assessorDocuments.some((d) => d.docType === 'DEGREE' || d.docType === 'MARKSHEET')), label: 'Degree Doc', labelHi: 'डिग्री फाइल', labelHg: 'Degree Doc', section: 'DOCUMENTS' },
  ];
}

export function computeProfileCompletion(p: AssessorOwnerProfile | null): { percent: number; missing: string[]; items: ProfileChecklistItem[] } {
  const items = getProfileChecklist(p);
  if (items.length === 0) return { percent: 0, missing: ['Profile'], items: [] };
  const done = items.filter((c) => c.ok).length;
  return {
    percent: Math.round((done / items.length) * 100),
    missing: items.filter((c) => !c.ok).map((c) => c.label),
    items,
  };
}

export function checkDateOverlap(aStart?: string, aEnd?: string, bStart?: string, bEnd?: string): boolean {
  if (!aStart || !bStart || !/^\d{4}-\d{2}-\d{2}$/.test(aStart) || !/^\d{4}-\d{2}-\d{2}$/.test(bStart)) return false;
  const e1 = aEnd && /^\d{4}-\d{2}-\d{2}$/.test(aEnd) && aEnd >= aStart ? aEnd : aStart;
  const e2 = bEnd && /^\d{4}-\d{2}-\d{2}$/.test(bEnd) && bEnd >= bStart ? bEnd : bStart;
  return aStart <= e2 && bStart <= e1;
}

export function isAssessorJob(job: JobPostItem): boolean {
  const hay = `${job.category || ''} ${job.subCategory || ''} ${job.projectDomainId || ''} ${(job as any).sector || ''} ${job.title || ''} ${(job.requiredSkills || []).join(' ')}`.toLowerCase();
  return /audit|assess|survey|tpi|mystery|kyc|verifier|quality/.test(hay);
}

export interface JobMatchResult {
  eligible: boolean;
  score: number;
  reasons: string[];
  gaps: string[];
}

export function evaluateAssessorJobMatch(job: JobPostItem & Record<string, any>, profile: AssessorOwnerProfile, isHi: boolean): JobMatchResult {
  const reasons: string[] = [];
  const gaps: string[] = [];
  let score = 0;

  // 1. Category / Sector alignment
  const jobText = `${job.category || ''} ${job.sector || ''} ${job.title || ''} ${(job.requiredSkills || []).join(' ')}`.toLowerCase();
  const profileSectors = profile.sectors.map((s) => s.toLowerCase());
  const sectorMatch =
    (job.sector && profileSectors.some((s) => job.sector.toLowerCase().includes(s) || s.includes(job.sector.toLowerCase()))) ||
    /audit|assess|survey|tpi|mystery|kyc/.test(jobText);
  if (sectorMatch) {
    score += 30;
    reasons.push(isHi ? 'श्रेणी/सेक्टर मेल खाता है' : 'Matches your audit sector');
  } else {
    gaps.push(isHi ? 'भिन्न सेक्टर' : 'Different sector');
  }

  // 2. Work Location & Mode
  const jMode = String(job.workMode || 'DISTRICT').toUpperCase();
  const pScope = String(profile.preferredWorkScope || 'DISTRICT').toUpperCase();
  const pModes = new Set((profile.workModes || []).map((m) => m.toUpperCase()));
  const pCity = (profile.city || '').toLowerCase().trim();
  const jCity = (job.city || '').toLowerCase().trim();
  const pState = (profile.state || '').toLowerCase().trim();
  const jState = (job.state || '').toLowerCase().trim();

  const canWorkAnywhere = pScope === 'PAN_INDIA' || pScope === 'INDIA' || pModes.has('PAN_INDIA');
  const cityMatch = Boolean(pCity && jCity && (jCity.includes(pCity) || pCity.includes(jCity)));
  const stateMatch = Boolean(pState && jState && jState.includes(pState));

  if (jMode === 'REMOTE' && (pModes.has('REMOTE') || canWorkAnywhere)) {
    score += 25;
    reasons.push(isHi ? 'रिमोट कार्य उपयुक्त' : 'Remote preference matched');
  } else if (cityMatch) {
    score += 25;
    reasons.push(isHi ? `आपके शहर (${profile.city}) में` : `Located in ${profile.city}`);
  } else if (canWorkAnywhere) {
    score += 22;
    reasons.push(isHi ? 'पूरे भारत के लिए उपलब्ध' : 'PAN India preference matched');
  } else if (jCity.includes('all india')) {
    score += 22;
    reasons.push(isHi ? 'अखिल भारतीय असाइनमेंट' : 'Open PAN India assignment');
  } else if (stateMatch && (pScope === 'STATE' || pModes.has('STATE'))) {
    score += 20;
    reasons.push(isHi ? `आपके राज्य (${profile.state}) में` : `Located in ${profile.state}`);
  } else {
    gaps.push(isHi ? `स्थान अंतर (${job.city || 'अन्य'})` : `Location outside preference (${job.city || 'Other'})`);
  }

  // 3. Experience check
  const reqExp = Number(job.minExperienceYears) || 0;
  if (reqExp <= 0 || profile.experienceYears >= reqExp) {
    score += 20;
    if (reqExp > 0) reasons.push(isHi ? `${profile.experienceYears} वर्ष अनुभव (आवश्यक: ${reqExp})` : `${profile.experienceYears} yrs meets ${reqExp}+ requirement`);
    else reasons.push(isHi ? 'अनुभव सीमा नहीं' : 'Open to your experience level');
  } else {
    gaps.push(isHi ? `${reqExp}+ वर्ष अनुभव आवश्यक` : `Requires ${reqExp}+ yrs experience`);
  }

  // 4. Skills alignment
  const reqSkills: string[] = Array.isArray(job.requiredSkills) ? job.requiredSkills : [];
  const userSkills = cleanAssessorSkills(profile.skills || []).map((x) => x.toLowerCase());
  const matchedSkill = reqSkills.find((rs) =>
    userSkills.some((us) => us.includes(String(rs).toLowerCase()) || String(rs).toLowerCase().includes(us))
  );
  if (reqSkills.length > 0) {
    if (matchedSkill) {
      score += 10;
      reasons.push(isHi ? `कौशल मेल: ${matchedSkill}` : `Skill match: ${matchedSkill}`);
    } else {
      gaps.push(isHi ? `वांछित कौशल: ${reqSkills.slice(0, 2).join(', ')}` : `Preferred skill: ${reqSkills.slice(0, 2).join(', ')}`);
    }
  }

  // 5. Qualification check
  const reqQual = String(job.qualificationRequired || '').trim().toLowerCase();
  const userQuals = `${profile.qualification} ${profile.qualifications.map((q) => q.degree).join(' ')}`.toLowerCase();
  if (!reqQual) {
    score += 15;
  } else if (reqQual.split(/[,/]/).some((part) => part.trim() && userQuals.includes(part.trim()))) {
    score += 15;
    reasons.push(isHi ? `योग्यता मेल (${job.qualificationRequired})` : `Meets qualification: ${job.qualificationRequired}`);
  } else {
    gaps.push(isHi ? `योग्यता: ${job.qualificationRequired}` : `Preferred qualification: ${job.qualificationRequired}`);
  }

  // 6. Verification bonus
  if (profile.verified) {
    score += 10;
    reasons.push(isHi ? 'सत्यापित असेसर प्रोफाइल' : 'Verified assessor status');
  }

  return { eligible: gaps.length === 0, score: Math.min(100, score), reasons, gaps };
}

export function isHiLang(language: Language | string | undefined): boolean {
  return language === 'hi';
}

export function fmtInr(amount: number): string {
  return `₹${Math.round(Number(amount) || 0).toLocaleString('en-IN')}`;
}
