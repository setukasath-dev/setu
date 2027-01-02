import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Switch,
  Image,
  StyleSheet,
  Platform,
  Linking,
} from 'react-native';
import { Language } from '../../i18n/translations';
import { SetuIcon } from '../SetuIcon';
import { ApiService } from '../../services/api';
import { pickDocumentFile, pickImageFromGallery } from '../../utils/mediaPicker';
import { showAppAlert, showAppToast } from '../../utils/appAlert';
import {
  ASSESSOR_SECTORS,
  AssessorCertification,
  AssessorDocumentItem,
  AssessorOwnerProfile,
  AssessorPalette,
  AssessorQualification,
  AssessorWorkExperience,
  DOC_TYPE_OPTIONS,
  ProfileSubTab,
  SUGGESTED_ASSESSOR_SKILLS,
  cleanAssessorSkills,
  cleanMaskedId,
  computeProfileCompletion,
  displayAssessorName,
  displayCityLabel,
  docTypeDisplay,
  formatDegreeLabel,
  getAssessorPalette,
  isHiLang,
  statusMeta,
  trAssessor,
  workModeLabel,
} from './assessorTypes';

interface AssessorProfileTabProps {
  profile: AssessorOwnerProfile;
  language: Language;
  isDark: boolean;
  initialSubTab?: ProfileSubTab;
  avatarBroken?: boolean;
  onAvatarError?: () => void;
  onProfileUpdated: (next: AssessorOwnerProfile) => void;
}

const ALT_ID_OPTIONS = [
  { id: 'MASKED_AADHAAR', en: 'Masked Aadhaar', hi: 'मास्क्ड आधार', hg: 'Masked Aadhaar' },
  { id: 'PAN', en: 'PAN', hi: 'पैन', hg: 'PAN' },
  { id: 'PASSPORT', en: 'Passport', hi: 'पासपोर्ट', hg: 'Passport' },
  { id: 'DRIVING_LICENCE', en: 'Driving Licence', hi: 'ड्राइविंग लाइसेंस', hg: 'DL' },
  { id: 'VOTER_ID', en: 'Voter ID', hi: 'वोटर ID', hg: 'Voter ID' },
];

const WORK_SCOPE_INFO: { id: 'DISTRICT' | 'STATE' | 'PAN_INDIA' | 'REMOTE'; hi: string; en: string; descEn: string; descHi: string }[] = [
  { id: 'DISTRICT', hi: 'जिला स्तर', en: 'District Only', descEn: 'Jobs in your city/district', descHi: 'सिर्फ अपने जिले के अवसर' },
  { id: 'STATE', hi: 'राज्य स्तर', en: 'State-wide', descEn: 'Anywhere in your state', descHi: 'पूरे राज्य में काम' },
  { id: 'PAN_INDIA', hi: 'पूरे भारत', en: 'PAN India', descEn: 'Open to travel across India', descHi: 'पूरे भारत में यात्रा योग्य' },
  { id: 'REMOTE', hi: 'रिमोट / ऑनलाइन', en: 'Remote', descEn: 'Desk / online audits only', descHi: 'घर से ऑनलाइन ऑडिट' },
];

export const AssessorProfileTab: React.FC<AssessorProfileTabProps> = ({
  profile,
  language,
  isDark,
  initialSubTab = 'OVERVIEW',
  avatarBroken: parentAvatarBroken,
  onAvatarError,
  onProfileUpdated,
}) => {
  const P = useMemo(() => getAssessorPalette(isDark), [isDark]);
  const s = useMemo(() => makeStyles(P), [P]);
  const isHi = isHiLang(language);
  const t = (hi: string, en: string, hg?: string) => trAssessor(language, hi, en, hg);
  const completion = useMemo(() => computeProfileCompletion(profile), [profile]);

  const [subTab, setSubTab] = useState<ProfileSubTab>(initialSubTab);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [localAvatarBroken, setLocalAvatarBroken] = useState(false);
  const [reapplyNote, setReapplyNote] = useState('');
  const [reapplying, setReapplying] = useState(false);
  const avatarBroken = Boolean(parentAvatarBroken || localAvatarBroken);

  // Basic Info
  const [fullName, setFullName] = useState(displayAssessorName(profile.name));
  const [bio, setBio] = useState(profile.bio || '');
  const [primaryQual, setPrimaryQual] = useState(profile.qualification || '');
  const [city, setCity] = useState(profile.city || '');
  const [locality, setLocality] = useState(profile.locality || '');
  const [stateName, setStateName] = useState(profile.state || '');
  const [expYears, setExpYears] = useState(String(profile.experienceYears || 0));
  const [sectors, setSectors] = useState<string[]>(profile.sectors || []);
  const [skillInput, setSkillInput] = useState('');
  const [skills, setSkills] = useState<string[]>(() => cleanAssessorSkills(profile.skills || []));
  const [workModes, setWorkModes] = useState<string[]>(profile.workModes || ['DISTRICT']);
  const [preferredWorkScope, setPreferredWorkScope] = useState<string>(profile.preferredWorkScope || 'DISTRICT');

  // Payout editing (write-only for full account number; masked display only)
  const [showPayoutForm, setShowPayoutForm] = useState(false);
  const [acctHolder, setAcctHolder] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [ifscCode, setIfscCode] = useState(profile.ifscCode || '');
  const [upiId, setUpiId] = useState('');

  // Consent
  const [consentAccepted, setConsentAccepted] = useState(Boolean(profile.aadhaarConsent?.accepted));
  const [altIdType, setAltIdType] = useState(profile.aadhaarConsent?.altIdType || 'PAN');

  // Education & Work (collapsible add/edit forms)
  const [qualifications, setQualifications] = useState<AssessorQualification[]>(profile.qualifications || []);
  const [showQualForm, setShowQualForm] = useState(false);
  const [editQualId, setEditQualId] = useState<string | null>(null);
  const [newDegree, setNewDegree] = useState('');
  const [newInst, setNewInst] = useState('');
  const [newYear, setNewYear] = useState('');
  const [newSpec, setNewSpec] = useState('');

  const [certifications, setCertifications] = useState<AssessorCertification[]>(profile.certifications || []);
  const [showCertForm, setShowCertForm] = useState(false);
  const [editCertId, setEditCertId] = useState<string | null>(null);
  const [newCertName, setNewCertName] = useState('');
  const [newCertIssuer, setNewCertIssuer] = useState('');
  const [newCertNo, setNewCertNo] = useState('');
  const [newCertExpiry, setNewCertExpiry] = useState('');

  const [workExp, setWorkExp] = useState<AssessorWorkExperience[]>(profile.workExperience || []);
  const [showProjForm, setShowProjForm] = useState(false);
  const [editProjId, setEditProjId] = useState<string | null>(null);
  const [legacyProjectsText, setLegacyProjectsText] = useState(profile.projects || '');
  const [newProjTitle, setNewProjTitle] = useState('');
  const [newProjOrg, setNewProjOrg] = useState('');
  const [newProjSector, setNewProjSector] = useState('');
  const [newProjDuration, setNewProjDuration] = useState('');
  const [newProjSummary, setNewProjSummary] = useState('');

  // Document Vault
  const [docType, setDocType] = useState<AssessorDocumentItem['docType']>('RESUME');
  const [docTitle, setDocTitle] = useState('');
  const [docExpiry, setDocExpiry] = useState('');

  const handleSaveCore = async (overrides?: Record<string, any>) => {
    const expNum = Number(expYears);
    if (!Number.isFinite(expNum) || expNum < 0 || expNum > 60) {
      showAppAlert(t('अमान्य अनुभव', 'Invalid Experience', 'Invalid Experience'), t('0 से 60 वर्ष के बीच दर्ज करें।', 'Enter experience between 0 and 60 years.', '0 se 60 ke beech daalein.'));
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: fullName.trim().length >= 2 ? fullName.trim() : undefined,
        bio: bio.trim(),
        qualification: primaryQual.trim(),
        projects: legacyProjectsText.trim(),
        city: city.trim(),
        locality: locality.trim(),
        state: stateName.trim(),
        experienceYears: Math.round(expNum),
        preferredWorkScope,
        workModes,
        sectors,
        skills,
        qualifications,
        certifications,
        workExperience: workExp,
        ...overrides,
      };
      const res = await ApiService.updateAssessorProfile(payload);
      if (res?.success && res.profile) {
        onProfileUpdated(res.profile);
        showAppToast(t('प्रोफाइल सहेजी गई', 'Profile saved', 'Profile saved'), '', 'success');
      } else {
        showAppAlert(t('त्रुटि', 'Error', 'Error'), res?.error || t('अपडेट विफल।', 'Could not update profile.', 'Update fail hua.'));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleUploadAvatar = async () => {
    setUploading(true);
    try {
      const picked = await pickImageFromGallery();
      if (!picked || !picked.base64) return;
      const up = await ApiService.uploadFile(picked.base64, picked.name || 'avatar.jpg', 'avatar', false);
      if (!up?.success) {
        showAppAlert(t('अपलोड विफल', 'Upload failed', 'Upload fail'), up?.error || 'Could not upload photo.');
        return;
      }
      const nextUrl = up.fullUrl || up.url;
      const res = await ApiService.updateAssessorProfile({ avatar: nextUrl });
      if (res?.success && res.profile) {
        setLocalAvatarBroken(false);
        onProfileUpdated(res.profile);
        showAppToast(t('फोटो अपडेट हुई', 'Profile photo updated', 'Photo updated'), '', 'success');
      } else {
        showAppAlert(t('त्रुटि', 'Error', 'Error'), res?.error || 'Could not save photo.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSavePayout = async () => {
    if (!bankAccount.trim() && !upiId.trim()) {
      showAppAlert(t('विवरण दर्ज करें', 'Enter details', 'Details daalein'), t('बैंक खाता नंबर या UPI ID भरें।', 'Enter a bank account number or UPI ID.', 'Bank ya UPI ID bharein.'));
      return;
    }
    setSaving(true);
    try {
      const res = await ApiService.updateAssessorProfile({
        accountHolderName: acctHolder.trim() || undefined,
        bankAccount: bankAccount.trim() || undefined,
        ifscCode: ifscCode.trim().toUpperCase() || undefined,
        upiId: upiId.trim() || undefined,
      });
      if (res?.success && res.profile) {
        onProfileUpdated(res.profile);
        setBankAccount('');
        setUpiId('');
        setShowPayoutForm(false);
        showAppToast(t('भुगतान विवरण सहेजा गया', 'Payout details saved', 'Payout saved'), '', 'success');
      } else {
        showAppAlert(t('त्रुटि', 'Error', 'Error'), res?.error || 'Could not save payout details.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveConsent = async () => {
    setSaving(true);
    try {
      const res = await ApiService.updateAssessorProfile({
        aadhaarConsent: { accepted: consentAccepted, altIdType },
      });
      if (res?.success && res.profile) {
        onProfileUpdated(res.profile);
        showAppToast(t('सहमति सुरक्षित हुई', 'Consent saved', 'Consent saved'), '', 'success');
      } else {
        showAppAlert(t('त्रुटि', 'Error', 'Error'), res?.error || 'Could not save consent.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveQualification = async () => {
    if (newDegree.trim().length < 2) {
      showAppAlert(t('योग्यता दर्ज करें', 'Degree required', 'Degree daalein'), t('डिग्री का नाम लिखें।', 'Enter degree name.', 'Degree name likhein.'));
      return;
    }
    const item = { id: editQualId || `qual_${Date.now()}`, degree: newDegree.trim(), institution: newInst.trim(), year: newYear.trim(), specialization: newSpec.trim() };
    const next = editQualId ? qualifications.map((q) => (q.id === editQualId ? item : q)) : [...qualifications, item];
    setQualifications(next);
    setEditQualId(null); setShowQualForm(false);
    setNewDegree(''); setNewInst(''); setNewYear(''); setNewSpec('');
    await handleSaveCore({ qualifications: next, qualification: primaryQual.trim() || item.degree });
  };

  const handleDeleteQualification = async (id: string) => {
    const next = qualifications.filter((x) => x.id !== id);
    setQualifications(next);
    await handleSaveCore({ qualifications: next });
  };

  const handleSaveCertification = async () => {
    if (newCertName.trim().length < 2) {
      showAppAlert(t('प्रमाणपत्र नाम दर्ज करें', 'Name required', 'Name daalein'), t('प्रमाणपत्र का नाम लिखें।', 'Enter certification name.', 'Cert name likhein.'));
      return;
    }
    if (newCertExpiry.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(newCertExpiry.trim())) {
      showAppAlert(t('तिथि प्रारूप', 'Date format', 'Date format'), 'Use YYYY-MM-DD format.');
      return;
    }
    const item = { id: editCertId || `cert_${Date.now()}`, name: newCertName.trim(), issuer: newCertIssuer.trim(), certNumber: newCertNo.trim(), expiryDate: newCertExpiry.trim() };
    const next = editCertId ? certifications.map((c) => (c.id === editCertId ? item : c)) : [...certifications, item];
    setCertifications(next);
    setEditCertId(null); setShowCertForm(false);
    setNewCertName(''); setNewCertIssuer(''); setNewCertNo(''); setNewCertExpiry('');
    await handleSaveCore({ certifications: next });
  };

  const handleDeleteCert = async (id: string) => {
    const next = certifications.filter((x) => x.id !== id);
    setCertifications(next);
    await handleSaveCore({ certifications: next });
  };

  const handleSaveProject = async () => {
    if (newProjTitle.trim().length < 2) {
      showAppAlert(t('प्रोजेक्ट नाम दर्ज करें', 'Title required', 'Title daalein'), t('प्रोजेक्ट शीर्षक लिखें।', 'Enter project title.', 'Project title likhein.'));
      return;
    }
    const item = { id: editProjId || `exp_${Date.now()}`, projectTitle: newProjTitle.trim(), organization: newProjOrg.trim(), sector: newProjSector.trim(), role: t('असेसर', 'Assessor', 'Assessor'), duration: newProjDuration.trim(), summary: newProjSummary.trim() };
    const next = editProjId ? workExp.map((w) => (w.id === editProjId ? item : w)) : [...workExp, item];
    setWorkExp(next);
    setEditProjId(null); setShowProjForm(false);
    setNewProjTitle(''); setNewProjOrg(''); setNewProjSector(''); setNewProjDuration(''); setNewProjSummary('');
    await handleSaveCore({ workExperience: next });
  };

  const handleDeleteProject = async (id: string) => {
    const next = workExp.filter((x) => x.id !== id);
    setWorkExp(next);
    await handleSaveCore({ workExperience: next });
  };

  const handleUploadDoc = async () => {
    if (docExpiry.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(docExpiry.trim())) {
      showAppAlert(t('तिथि प्रारूप', 'Date format', 'Date format'), 'Use YYYY-MM-DD format.');
      return;
    }
    setUploading(true);
    try {
      const picked = await pickDocumentFile();
      if (!picked || !picked.base64) return;
      const up = await ApiService.uploadFile(picked.base64, picked.name, 'kyc', true);
      if (!up?.success) {
        showAppAlert(t('अपलोड विफल', 'Upload failed', 'Upload fail'), up?.error || 'Could not upload file.');
        return;
      }
      const saveRes = await ApiService.updateAssessorProfile({
        newDocument: {
          docType,
          title: docTitle.trim() || docTypeDisplay(docType, isHi),
          fileRef: up.privateRef || up.filename,
          fileName: picked.name,
          expiryDate: docExpiry.trim(),
        },
      });
      if (saveRes?.success && saveRes.profile) {
        onProfileUpdated(saveRes.profile);
        setDocTitle(''); setDocExpiry('');
        if (Array.isArray(saveRes.warnings) && saveRes.warnings.length > 0) {
          showAppAlert(t('अपलोड हुआ (चेतावनी)', 'Uploaded with warning', 'Uploaded (warning)'), saveRes.warnings.join('\n'));
        } else {
          showAppToast(t('दस्तावेज़ अपलोड हुआ', 'Document uploaded', 'Doc uploaded'), picked.name, 'success');
        }
      } else {
        showAppAlert(t('त्रुटि', 'Error', 'Error'), saveRes?.error || 'Could not save document.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleReplaceDoc = async (docId: string) => {
    setUploading(true);
    try {
      const picked = await pickDocumentFile();
      if (!picked || !picked.base64) return;
      const up = await ApiService.uploadFile(picked.base64, picked.name, 'kyc', true);
      if (!up?.success) {
        showAppAlert(t('अपलोड विफल', 'Upload failed', 'Upload fail'), up?.error || 'Could not upload file.');
        return;
      }
      const res = await ApiService.replaceAssessorDocument(docId, {
        fileRef: up.privateRef || up.filename,
        fileName: picked.name,
      });
      if (res?.success && res.profile) {
        onProfileUpdated(res.profile);
        showAppToast(t('दस्तावेज़ बदला गया', 'Document resubmitted', 'Doc resubmitted'), picked.name, 'success');
      } else {
        showAppAlert(t('त्रुटि', 'Error', 'Error'), res?.error || 'Could not replace document.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handlePreviewDoc = async (docId: string) => {
    setUploading(true);
    try {
      const res = await ApiService.getAssessorDocPreviewUrl(docId);
      const url = res?.fullPreviewUrl || res?.previewUrl;
      if (res?.success && url) {
        if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer');
        else await Linking.openURL(url);
      } else {
        showAppAlert(t('प्रीव्यू असफल', 'Preview unavailable', 'Preview fail'), res?.error || 'Could not generate preview link.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    setUploading(true);
    try {
      const res = await ApiService.deleteAssessorDocument(docId);
      if (res?.success && res.profile) {
        onProfileUpdated(res.profile);
        showAppToast(t('दस्तावेज़ हटाया गया', 'Document removed', 'Doc removed'), '', 'info');
      } else {
        showAppAlert(t('त्रुटि', 'Error', 'Error'), res?.error || 'Could not delete document.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleReapplyKyc = async () => {
    setReapplying(true);
    try {
      const res = await ApiService.reapplyPartnerKyc(reapplyNote.trim());
      if (res?.success) {
        setReapplyNote('');
        onProfileUpdated({
          ...profile,
          moderationStatus: 'PENDING',
          kycStatus: 'PENDING',
          kycReviewerNotes: '',
          kycResubmitNote: res.kyc?.resubmitNote || reapplyNote.trim(),
          kycResubmittedAt: res.kyc?.resubmittedAt || new Date().toISOString(),
          kycResubmissionCount: Number(res.kyc?.resubmissionCount) || (Number(profile.kycResubmissionCount) || 0) + 1,
        });
        showAppToast(
          t('KYC पुनः जमा हुआ', 'KYC Re-applied', 'KYC Dobara Submit Hua'),
          t('एडमिन समीक्षा के लिए भेज दिया गया है।', 'Sent back for Admin review.', 'Admin review ke liye bhej diya gaya hai.'),
          'success'
        );
      } else {
        showAppAlert(t('त्रुटि', 'Error', 'Error'), res?.error || 'Could not re-apply for KYC.');
      }
    } finally {
      setReapplying(false);
    }
  };

  const toggleSector = (sec: string) => setSectors((prev) => (prev.includes(sec) ? prev.filter((x) => x !== sec) : [...prev, sec]));
  const toggleWorkMode = (m: string) => setWorkModes((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));

  const docRows: { id?: string; label: string; type: AssessorDocumentItem['docType']; status: string; note?: string; expiry?: string; name?: string; hasFile?: boolean; canModify?: boolean; warnings?: string[] }[] =
    profile.assessorDocuments.length > 0
      ? profile.assessorDocuments.map((d) => ({
          id: d.id,
          label: !d.title || /Document$/i.test(d.title) ? docTypeDisplay(d.docType, isHi) : d.title,
          type: d.docType,
          status: d.status,
          note: d.reviewerNote,
          expiry: d.expiryDate,
          name: d.fileName,
          hasFile: d.hasFile,
          canModify: d.status !== 'VERIFIED',
          warnings: d.warnings || [],
        }))
      : [
          { label: t('रिज्यूमे', 'Resume', 'Resume'), type: 'RESUME', status: profile.legacyDocs.hasResume ? 'UPLOADED' : 'MISSING' },
          { label: t('आधार', 'Aadhaar', 'Aadhaar'), type: 'AADHAAR', status: profile.legacyDocs.hasAadhaar ? (profile.verified ? 'VERIFIED' : 'PENDING') : 'MISSING' },
          { label: t('पैन', 'PAN', 'PAN'), type: 'PAN', status: profile.legacyDocs.hasPan ? (profile.verified ? 'VERIFIED' : 'PENDING') : 'MISSING' },
          { label: t('डिग्री / मार्कशीट', 'Degree / Marksheet', 'Degree'), type: 'DEGREE', status: profile.legacyDocs.hasDegree ? 'UPLOADED' : 'MISSING' },
        ];

  const missingItems = completion.items.filter((i) => !i.ok);

  return (
    <View style={{ gap: 12 }}>
      {/* Professional Profile Summary Header + Actionable Checklist */}
      <View style={s.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <TouchableOpacity onPress={() => void handleUploadAvatar()} disabled={uploading} activeOpacity={0.85} style={s.avatarWrap}>
            {profile.avatar && !avatarBroken ? (
              <Image
                source={{ uri: profile.avatar }}
                style={s.avatarImg}
                onError={() => {
                  setLocalAvatarBroken(true);
                  onAvatarError?.();
                }}
              />
            ) : (
              <View style={s.avatarFallback}>
                <Text style={s.avatarLetter}>{(displayAssessorName(profile.name) || 'A').charAt(0).toUpperCase()}</Text>
              </View>
            )}
            <View style={s.avatarEditDot}>
              <SetuIcon name="camera" size={11} color="#FFFFFF" />
            </View>
          </TouchableOpacity>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.heroName} numberOfLines={1}>{displayAssessorName(profile.name)}</Text>
            <Text style={s.itemSub} numberOfLines={2}>
              {profile.qualification ? `${t('शिक्षा', 'Education', 'Education')}: ${formatDegreeLabel(profile.qualification)}` : t('शिक्षा जोड़ें', 'Add your education', 'Degree jodein')}
              {profile.city ? ` • ${displayCityLabel(profile.city, isHi)}` : ''}
            </Text>
            <Text style={[s.itemSub, { color: P.indigo, fontWeight: '700' }]}>
              {t('कार्य दायरा', 'Work Area', 'Work Area')}: {workModeLabel(profile.preferredWorkScope, isHi)}
            </Text>
          </View>
          {(() => {
            const isRejected = !profile.verified && profile.kycStatus === 'REJECTED';
            return (
              <View style={[s.badge, { backgroundColor: profile.verified ? P.successBg : isRejected ? P.dangerBg : P.warningBg }]}>
                <Text style={[s.badgeText, { color: profile.verified ? P.success : isRejected ? P.danger : P.warning }]}>
                  {profile.verified ? t('सत्यापित', 'Verified', 'Verified') : isRejected ? t('अस्वीकृत', 'Rejected', 'Rejected') : t('लंबित', 'Pending', 'Pending')}
                </Text>
              </View>
            );
          })()}
        </View>

        {/* Visual Progress + Clickable Missing Checklist */}
        <View style={s.checklistBox}>
          <View style={s.cardHead}>
            <Text style={s.label}>{t('प्रोफाइल पूर्णता', 'Profile Completion', 'Profile Completion')}</Text>
            <Text style={[s.label, { color: P.indigo }]}>{completion.percent}%</Text>
          </View>
          <View style={s.progressTrack}>
            <View style={[s.progressFill, { width: `${completion.percent}%` as any }]} />
          </View>
          {missingItems.length === 0 ? (
            <Text style={[s.itemSub, { color: P.success, fontWeight: '700' }]}>
              ✓ {t('आपकी प्रोफाइल पूरी तरह तैयार है!', 'Your profile is 100% complete!', 'Profile 100% complete hai!')}
            </Text>
          ) : (
            <View style={{ gap: 6, marginTop: 4 }}>
              <Text style={s.itemSub}>
                {t('प्रोफाइल पूरी करने के लिए ये बाकी हैं:', 'Remaining items to complete your profile:', 'Profile complete karne ke liye ye baaki hain:')}
              </Text>
              <View style={s.chipWrap}>
                {missingItems.map((m) => (
                  <TouchableOpacity key={m.id} style={s.missingChip} onPress={() => setSubTab(m.section)}>
                    <Text style={s.missingChipText}>+ {trAssessor(language, m.labelHi, m.label, m.labelHg)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
        </View>
      </View>

      {/* Compact Rejection Alert if viewing another sub-tab */}
      {!profile.verified && profile.kycStatus === 'REJECTED' && subTab !== 'DOCUMENTS' && (
        <TouchableOpacity
          style={[s.card, { borderColor: P.danger, backgroundColor: P.dangerBg, flexDirection: 'row', alignItems: 'center', gap: 10 }]}
          onPress={() => setSubTab('DOCUMENTS')}
        >
          <SetuIcon name="alert" size={18} color={P.danger} />
          <View style={{ flex: 1 }}>
            <Text style={[s.itemTitle, { color: P.danger }]}>{t('KYC अस्वीकृत — पुनः आवेदन करें', 'KYC Rejected — Re-apply Now', 'KYC Rejected — Dobara Apply Karein')}</Text>
            {Boolean(profile.kycReviewerNotes) && (
              <Text style={[s.itemSub, { color: P.danger }]} numberOfLines={2}>{t('कारण', 'Reason', 'Reason')}: {profile.kycReviewerNotes}</Text>
            )}
          </View>
          <Text style={[s.linkText, { color: P.danger }]}>{t('खोलें →', 'Open →', 'Open →')}</Text>
        </TouchableOpacity>
      )}

      {/* Clean 3-Part Segmented Navigation */}
      <View style={s.segBar}>
        {([
          { id: 'OVERVIEW' as const, label: t('बुनियादी', 'Basic Info', 'Basic Info') },
          { id: 'EXPERIENCE' as const, label: t('शिक्षा व काम', 'Education & Work', 'Education') },
          { id: 'DOCUMENTS' as const, label: t('दस्तावेज़ व KYC', 'Documents & KYC', 'Docs & KYC') },
        ]).map((tabItem) => {
          const active = subTab === tabItem.id;
          return (
            <TouchableOpacity key={tabItem.id} style={[s.segBtn, active && s.segBtnActive]} onPress={() => setSubTab(tabItem.id)}>
              <Text style={[s.segText, active && s.segTextActive]} numberOfLines={1}>{tabItem.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ================= TAB 1: BASIC INFO & PAYOUT ================= */}
      {subTab === 'OVERVIEW' && (
        <>
          <View style={s.card}>
            <Text style={s.cardTitle}>{t('मूल जानकारी और कार्य पसंद', 'Personal Info & Work Preferences', 'Personal & Work Info')}</Text>
            <Text style={s.label}>{t('पूरा नाम', 'Full Name', 'Full Name')}</Text>
            <TextInput style={s.input} value={fullName} onChangeText={setFullName} placeholder="Your full name" placeholderTextColor={P.textMuted} />

            <Text style={s.label}>{t('मुख्य डिग्री / योग्यता', 'Primary Qualification (shown on dashboard)', 'Primary Degree')}</Text>
            <TextInput style={s.input} value={primaryQual} onChangeText={setPrimaryQual} placeholder={t('जैसे B.Tech Civil / BCA / MBA', 'e.g. B.Tech Civil / BCA / MBA', 'e.g. BCA / MBA')} placeholderTextColor={P.textMuted} />

            <Text style={s.label}>{t('प्रोफाइल सारांश', 'About / Professional Summary', 'Summary')}</Text>
            <TextInput style={[s.input, s.textarea]} multiline value={bio} onChangeText={setBio} placeholder={t('अपने ऑडिट/असेसमेंट अनुभव का छोटा परिचय लिखें', 'Short intro about your audit & field experience', 'Short intro likhein')} placeholderTextColor={P.textMuted} />

            <View style={s.row2}>
              <View style={{ flex: 1, minWidth: 130 }}>
                <Text style={s.label}>{t('शहर', 'City', 'City')}</Text>
                <TextInput style={s.input} value={city} onChangeText={setCity} placeholder="Bhopal" placeholderTextColor={P.textMuted} />
              </View>
              <View style={{ flex: 1, minWidth: 130 }}>
                <Text style={s.label}>{t('राज्य', 'State', 'State')}</Text>
                <TextInput style={s.input} value={stateName} onChangeText={setStateName} placeholder="Madhya Pradesh" placeholderTextColor={P.textMuted} />
              </View>
            </View>
            <View style={s.row2}>
              <View style={{ flex: 1, minWidth: 130 }}>
                <Text style={s.label}>{t('इलाका', 'Locality', 'Area')}</Text>
                <TextInput style={s.input} value={locality} onChangeText={setLocality} placeholder="e.g. MP Nagar" placeholderTextColor={P.textMuted} />
              </View>
              <View style={{ flex: 1, minWidth: 110 }}>
                <Text style={s.label}>{t('अनुभव (वर्ष)', 'Experience (Yrs)', 'Exp (Yrs)')}</Text>
                <TextInput style={s.input} keyboardType="numeric" value={expYears} onChangeText={(v) => setExpYears(v.replace(/\D/g, '').slice(0, 2))} />
              </View>
            </View>

            <Text style={s.label}>{t('आप कहाँ काम कर सकते हैं?', 'Where can you work?', 'Work Area')}</Text>
            <View style={s.scopeGrid}>
              {WORK_SCOPE_INFO.map((w) => {
                const active = preferredWorkScope === w.id;
                return (
                  <TouchableOpacity
                    key={w.id}
                    style={[s.scopeCard, active && s.scopeCardActive]}
                    onPress={() => {
                      setPreferredWorkScope(w.id);
                      if (!workModes.includes(w.id)) toggleWorkMode(w.id);
                    }}
                  >
                    <Text style={[s.scopeTitle, active && { color: '#FFFFFF' }]}>{isHi ? w.hi : w.en}</Text>
                    <Text style={[s.scopeSub, active && { color: '#E0E7FF' }]}>{isHi ? w.descHi : w.descEn}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={s.label}>
              {t('कार्य सेक्टर चुनें', 'Work Sectors', 'Work Sectors')}{' '}
              {sectors.length === 0 ? <Text style={{ color: P.warning }}>• {t('कम से कम 1 चुनें', 'Pick at least 1', 'Select 1+')}</Text> : null}
            </Text>
            <View style={s.chipWrap}>
              {ASSESSOR_SECTORS.map((sec) => {
                const active = sectors.includes(sec);
                return (
                  <TouchableOpacity key={sec} style={[s.chip, active && s.chipActive]} onPress={() => toggleSector(sec)}>
                    <Text style={[s.chipText, active && s.chipTextActive]}>{sec}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={s.label}>{t('कौशल (Skills)', 'Skills', 'Skills')}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput style={[s.input, { flex: 1 }]} value={skillInput} onChangeText={setSkillInput} placeholder={t('कौशल लिखें', 'Type a skill', 'Type skill')} placeholderTextColor={P.textMuted} />
              <TouchableOpacity style={s.secondaryBtn} onPress={() => { const sk = skillInput.trim(); if (!sk || skills.some((x) => x.toLowerCase() === sk.toLowerCase())) return; setSkills((prev) => [...prev, sk]); setSkillInput(''); }}>
                <SetuIcon name="plus" size={16} color={P.indigo} />
                <Text style={s.secondaryBtnText}>{t('जोड़ें', 'Add', 'Add')}</Text>
              </TouchableOpacity>
            </View>
            <View style={s.chipWrap}>
              {SUGGESTED_ASSESSOR_SKILLS.filter((sg) => !skills.some((x) => x.toLowerCase() === sg.toLowerCase())).slice(0, 6).map((sg) => (
                <TouchableOpacity key={sg} style={s.chip} onPress={() => setSkills((prev) => [...prev, sg])}>
                  <Text style={s.chipText}>+ {sg}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {skills.length > 0 && (
              <>
                <Text style={[s.label, { marginTop: 4 }]}>{t('आपके चुने हुए कौशल', 'Selected Skills', 'Selected Skills')}</Text>
                <View style={s.chipWrap}>
                  {skills.map((sk) => (
                    <TouchableOpacity key={sk} accessibilityRole="button" accessibilityLabel={`Remove skill ${sk}`} style={s.tagChip} onPress={() => setSkills((prev) => prev.filter((x) => x !== sk))}>
                      <Text style={s.tagChipText} numberOfLines={1}>{sk}</Text>
                      <SetuIcon name="x" size={12} color={P.indigo} />
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            <TouchableOpacity style={[s.primaryBtn, { marginTop: 6 }]} onPress={() => void handleSaveCore()} disabled={saving}>
              {saving ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={s.primaryBtnText}>{t('बदलाव सहेजें', 'Save Changes', 'Save Changes')}</Text>}
            </TouchableOpacity>
          </View>

          {/* Editable Bank / UPI Payout Details */}
          <View style={s.card}>
            <View style={s.cardHead}>
              <View style={s.headLeft}>
                <SetuIcon name="wallet" size={17} color={P.indigo} />
                <Text style={s.cardTitle}>{t('भुगतान खाते (Bank / UPI)', 'Payout Details (Bank / UPI)', 'Bank / UPI')}</Text>
              </View>
              <TouchableOpacity onPress={() => setShowPayoutForm((v) => !v)}>
                <Text style={s.linkText}>{showPayoutForm ? t('बंद करें', 'Cancel', 'Close') : profile.hasBankOrUpi ? t('बदलें', 'Update', 'Update') : t('+ जोड़ें', '+ Add', '+ Add')}</Text>
              </TouchableOpacity>
            </View>
            <View style={s.row2}>
              <View style={s.kvBox}>
                <Text style={s.kvLabel}>{t('बैंक खाता', 'Bank Account', 'Bank')}</Text>
                <Text style={s.kvVal}>{profile.bankMasked || t('नहीं जोड़ा गया', 'Not added', 'Not added')}</Text>
              </View>
              <View style={s.kvBox}>
                <Text style={s.kvLabel}>UPI ID</Text>
                <Text style={s.kvVal}>{profile.upiMasked || t('नहीं जोड़ा गया', 'Not added', 'Not added')}</Text>
              </View>
            </View>
            {showPayoutForm && (
              <View style={s.addBox}>
                <TextInput style={s.input} value={acctHolder} onChangeText={setAcctHolder} placeholder={t('खाताधारक का नाम', 'Account holder name', 'Account holder name')} placeholderTextColor={P.textMuted} />
                <TextInput style={s.input} value={bankAccount} onChangeText={(v) => setBankAccount(v.replace(/\D/g, '').slice(0, 18))} keyboardType="numeric" placeholder={t('बैंक खाता संख्या (9–18 अंक)', 'Bank account number (9–18 digits)', 'Account number')} placeholderTextColor={P.textMuted} />
                <TextInput style={s.input} value={ifscCode} onChangeText={(v) => setIfscCode(v.toUpperCase().slice(0, 11))} autoCapitalize="characters" placeholder="IFSC (e.g. SBIN0001234)" placeholderTextColor={P.textMuted} />
                <TextInput style={s.input} value={upiId} onChangeText={setUpiId} autoCapitalize="none" placeholder="UPI ID (e.g. name@upi)" placeholderTextColor={P.textMuted} />
                <TouchableOpacity style={s.primaryBtn} onPress={() => void handleSavePayout()} disabled={saving}>
                  <Text style={s.primaryBtnText}>{t('भुगतान विवरण सहेजें', 'Save Payout Details', 'Save Payout')}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </>
      )}

      {/* ================= TAB 2: EDUCATION, CERTS & PROJECTS ================= */}
      {subTab === 'EXPERIENCE' && (
        <>
          {/* Qualifications */}
          <View style={s.card}>
            <View style={s.cardHead}>
              <View style={s.headLeft}>
                <SetuIcon name="award" size={18} color={P.indigo} />
                <Text style={s.cardTitle}>{t('शिक्षा / डिग्री', 'Education', 'Education')}</Text>
              </View>
              <TouchableOpacity onPress={() => { setEditQualId(null); setNewDegree(''); setNewInst(''); setNewYear(''); setNewSpec(''); setShowQualForm((v) => !v); }}>
                <Text style={s.linkText}>{showQualForm ? t('बंद करें', 'Close', 'Close') : t('+ जोड़ें', '+ Add', '+ Add')}</Text>
              </TouchableOpacity>
            </View>
            {qualifications.length === 0 && profile.qualification ? (
              <View style={s.listItem}>
                <View style={{ flex: 1 }}>
                  <Text style={s.itemTitle}>{profile.qualification.toUpperCase()}</Text>
                  <Text style={s.itemSub}>{t('पूरी जानकारी जोड़ने के लिए + जोड़ें दबाएँ', 'Tap + Add to enter college & passing year', 'College & year add karein')}</Text>
                </View>
              </View>
            ) : null}
            {qualifications.map((q) => (
              <View key={q.id} style={s.listItem}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.itemTitle}>{formatDegreeLabel(q.degree)}</Text>
                  <Text style={s.itemSub}>{[q.institution, q.specialization, q.year].filter(Boolean).join(' • ') || t('विवरण जोड़ें', 'Add details', 'Add details')}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TouchableOpacity onPress={() => { setEditQualId(q.id); setNewDegree(q.degree); setNewInst(q.institution); setNewYear(q.year); setNewSpec(q.specialization); setShowQualForm(true); }}>
                    <Text style={s.linkText}>{t('संपादित', 'Edit', 'Edit')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Delete ${q.degree}`} onPress={() => void handleDeleteQualification(q.id)}>
                    <SetuIcon name="trash" size={15} color={P.danger} />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
            {showQualForm && (
              <View style={s.addBox}>
                <View style={s.row2}>
                  <TextInput style={[s.input, { flex: 1, minWidth: 130 }]} value={newDegree} onChangeText={setNewDegree} placeholder="Degree (e.g. BCA / B.Tech)" placeholderTextColor={P.textMuted} />
                  <TextInput style={[s.input, { width: 92 }]} value={newYear} onChangeText={setNewYear} placeholder="Year" keyboardType="numeric" placeholderTextColor={P.textMuted} />
                </View>
                <View style={s.row2}>
                  <TextInput style={[s.input, { flex: 1, minWidth: 130 }]} value={newInst} onChangeText={setNewInst} placeholder="College / University" placeholderTextColor={P.textMuted} />
                  <TextInput style={[s.input, { flex: 1, minWidth: 130 }]} value={newSpec} onChangeText={setNewSpec} placeholder="Branch / Specialization" placeholderTextColor={P.textMuted} />
                </View>
                <TouchableOpacity style={s.primaryBtn} onPress={() => void handleSaveQualification()}>
                  <Text style={s.primaryBtnText}>{editQualId ? t('अपडेट करें', 'Update Education', 'Update') : t('शिक्षा जोड़ें', 'Save Education', 'Save')}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Certifications */}
          <View style={s.card}>
            <View style={s.cardHead}>
              <View style={s.headLeft}>
                <SetuIcon name="file-check" size={18} color={P.indigo} />
                <Text style={s.cardTitle}>{t('प्रमाणपत्र', 'Certifications', 'Certifications')}</Text>
              </View>
              <TouchableOpacity onPress={() => { setEditCertId(null); setNewCertName(''); setNewCertIssuer(''); setNewCertNo(''); setNewCertExpiry(''); setShowCertForm((v) => !v); }}>
                <Text style={s.linkText}>{showCertForm ? t('बंद करें', 'Close', 'Close') : t('+ जोड़ें', '+ Add', '+ Add')}</Text>
              </TouchableOpacity>
            </View>
            {certifications.length === 0 && !showCertForm && (
              <Text style={s.itemSub}>{t('कोई प्रमाणपत्र नहीं जोड़ा गया (जैसे ToA, ISO Auditor)।', 'No certifications added yet (e.g. ToA, ISO Lead Auditor).', 'Abhi koi certificate add nahi hai.')}</Text>
            )}
            {certifications.map((ct) => (
              <View key={ct.id} style={s.listItem}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.itemTitle}>{ct.name}</Text>
                  <Text style={s.itemSub}>{[ct.issuer, ct.certNumber, ct.expiryDate ? `Exp: ${ct.expiryDate}` : ''].filter(Boolean).join(' • ')}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TouchableOpacity onPress={() => { setEditCertId(ct.id); setNewCertName(ct.name); setNewCertIssuer(ct.issuer); setNewCertNo(ct.certNumber); setNewCertExpiry(ct.expiryDate); setShowCertForm(true); }}>
                    <Text style={s.linkText}>{t('संपादित', 'Edit', 'Edit')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => void handleDeleteCert(ct.id)}>
                    <SetuIcon name="trash" size={15} color={P.danger} />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
            {showCertForm && (
              <View style={s.addBox}>
                <TextInput style={s.input} value={newCertName} onChangeText={setNewCertName} placeholder="Certification name (e.g. ToA / ISO Auditor)" placeholderTextColor={P.textMuted} />
                <View style={s.row2}>
                  <TextInput style={[s.input, { flex: 1, minWidth: 120 }]} value={newCertIssuer} onChangeText={setNewCertIssuer} placeholder="Issuer" placeholderTextColor={P.textMuted} />
                  <TextInput style={[s.input, { flex: 1, minWidth: 120 }]} value={newCertNo} onChangeText={setNewCertNo} placeholder="Certificate ID" placeholderTextColor={P.textMuted} />
                </View>
                <TextInput style={s.input} value={newCertExpiry} onChangeText={setNewCertExpiry} placeholder="Expiry YYYY-MM-DD (optional)" placeholderTextColor={P.textMuted} />
                <TouchableOpacity style={s.primaryBtn} onPress={() => void handleSaveCertification()}>
                  <Text style={s.primaryBtnText}>{editCertId ? t('अपडेट करें', 'Update Certification', 'Update') : t('प्रमाणपत्र सहेजें', 'Save Certification', 'Save')}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Project Experience */}
          <View style={s.card}>
            <View style={s.cardHead}>
              <View style={s.headLeft}>
                <SetuIcon name="briefcase" size={18} color={P.indigo} />
                <Text style={s.cardTitle}>{t('प्रोजेक्ट अनुभव', 'Projects & Field Experience', 'Projects')}</Text>
              </View>
              <TouchableOpacity onPress={() => { setEditProjId(null); setNewProjTitle(''); setNewProjOrg(''); setNewProjSector(''); setNewProjDuration(''); setNewProjSummary(''); setShowProjForm((v) => !v); }}>
                <Text style={s.linkText}>{showProjForm ? t('बंद करें', 'Close', 'Close') : t('+ जोड़ें', '+ Add', '+ Add')}</Text>
              </TouchableOpacity>
            </View>
            {workExp.length === 0 && (
              <View style={{ gap: 6 }}>
                <Text style={s.label}>{t('त्वरित प्रोजेक्ट सारांश', 'Past Projects Summary', 'Projects Summary')}</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput style={[s.input, { flex: 1 }]} value={legacyProjectsText} onChangeText={setLegacyProjectsText} placeholder="e.g. PMKVY Center Audit, Swachh Survekshan" placeholderTextColor={P.textMuted} />
                  <TouchableOpacity style={s.secondaryBtn} onPress={() => void handleSaveCore({ projects: legacyProjectsText.trim() })}>
                    <Text style={s.secondaryBtnText}>{t('सहेजें', 'Save', 'Save')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
            {workExp.map((w) => (
              <View key={w.id} style={s.listItem}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.itemTitle}>{w.projectTitle}</Text>
                  <Text style={s.itemSub}>{[w.organization, w.sector, w.duration].filter(Boolean).join(' • ')}</Text>
                  {Boolean(w.summary) && <Text style={[s.itemSub, { marginTop: 2 }]}>{w.summary}</Text>}
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TouchableOpacity onPress={() => { setEditProjId(w.id); setNewProjTitle(w.projectTitle); setNewProjOrg(w.organization); setNewProjSector(w.sector); setNewProjDuration(w.duration); setNewProjSummary(w.summary); setShowProjForm(true); }}>
                    <Text style={s.linkText}>{t('संपादित', 'Edit', 'Edit')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => void handleDeleteProject(w.id)}>
                    <SetuIcon name="trash" size={15} color={P.danger} />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
            {showProjForm && (
              <View style={s.addBox}>
                <TextInput style={s.input} value={newProjTitle} onChangeText={setNewProjTitle} placeholder="Project title *" placeholderTextColor={P.textMuted} />
                <View style={s.row2}>
                  <TextInput style={[s.input, { flex: 1, minWidth: 120 }]} value={newProjOrg} onChangeText={setNewProjOrg} placeholder="Organization / Client" placeholderTextColor={P.textMuted} />
                  <TextInput style={[s.input, { flex: 1, minWidth: 120 }]} value={newProjSector} onChangeText={setNewProjSector} placeholder="Sector" placeholderTextColor={P.textMuted} />
                </View>
                <TextInput style={s.input} value={newProjDuration} onChangeText={setNewProjDuration} placeholder="Duration (e.g. Jan - Jun 2026)" placeholderTextColor={P.textMuted} />
                <TextInput style={[s.input, s.textarea]} multiline value={newProjSummary} onChangeText={setNewProjSummary} placeholder="What did you audit / deliver?" placeholderTextColor={P.textMuted} />
                <TouchableOpacity style={s.primaryBtn} onPress={() => void handleSaveProject()}>
                  <Text style={s.primaryBtnText}>{editProjId ? t('अपडेट करें', 'Update Project', 'Update') : t('प्रोजेक्ट सहेजें', 'Save Project', 'Save')}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </>
      )}

      {/* ================= TAB 3: DOCUMENTS & KYC ================= */}
      {subTab === 'DOCUMENTS' && (
        <>
          {/* KYC Rejected -> Re-apply Card (or Re-submitted Notice) */}
          {!profile.verified && profile.kycStatus === 'REJECTED' && (
            <View style={[s.card, { borderColor: P.danger, backgroundColor: P.dangerBg }]}>
              <View style={s.headLeft}>
                <SetuIcon name="alert" size={18} color={P.danger} />
                <Text style={[s.cardTitle, { color: P.danger }]}>{t('KYC आवेदन अस्वीकृत', 'KYC Application Rejected', 'KYC Reject Hua Hai')}</Text>
              </View>
              <Text style={[s.itemSub, { color: P.text }]}>
                {profile.kycReviewerNotes
                  ? `${t('कारण', 'Admin Reason', 'Reason')}: ${profile.kycReviewerNotes}`
                  : t('कृपया अपनी प्रोफाइल व दस्तावेज़ सुधारें और नीचे से दोबारा आवेदन करें।', 'Please update any missing/incorrect details or documents below, then re-apply for review.', 'Apne documents/details fix karke neeche se dobara apply karein.')}
              </Text>
              <TextInput
                style={[s.input, { backgroundColor: P.white }]}
                value={reapplyNote}
                onChangeText={setReapplyNote}
                placeholder={t('आपने क्या सुधारा? (वैकल्पिक)', 'What did you fix? (optional note for Admin)', 'Kya fix kiya? (optional)')}
                placeholderTextColor={P.textMuted}
              />
              <TouchableOpacity
                style={[s.primaryBtn, { backgroundColor: P.danger }]}
                onPress={() => void handleReapplyKyc()}
                disabled={reapplying}
              >
                {reapplying ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={s.primaryBtnText}>{t('KYC के लिए पुनः आवेदन करें', 'Re-apply for KYC', 'Dobara KYC Apply Karein')}</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
          {!profile.verified && profile.kycStatus === 'PENDING' && Boolean(profile.kycResubmittedAt) && (
            <View style={[s.privacyNote, { padding: 12, borderRadius: 12 }]}>
              <SetuIcon name="clock" size={15} color={P.info} />
              <Text style={s.privacyText}>
                {t(
                  `आपका KYC पुनः आवेदन (${new Date(profile.kycResubmittedAt!).toLocaleDateString('hi-IN')}) एडमिन समीक्षा में है।`,
                  `KYC re-applied on ${new Date(profile.kycResubmittedAt!).toLocaleDateString('en-IN')} — under Admin review.`,
                  `KYC dobara submit ho gaya (${new Date(profile.kycResubmittedAt!).toLocaleDateString('en-IN')}) — review chal raha hai.`
                )}
              </Text>
            </View>
          )}

          {/* Clean Non-Truncating Identity Card */}
          <View style={s.card}>
            <View style={s.cardHead}>
              <View style={s.headLeft}>
                <SetuIcon name="shield-check" size={18} color={P.indigo} />
                <Text style={s.cardTitle}>{t('पहचान संख्याएँ (सुरक्षित)', 'Identity Summary', 'Identity Summary')}</Text>
              </View>
              {(() => {
                const isRejected = !profile.verified && profile.kycStatus === 'REJECTED';
                return (
                  <View style={[s.badge, { backgroundColor: profile.verified ? P.successBg : isRejected ? P.dangerBg : P.warningBg }]}>
                    <Text style={[s.badgeText, { color: profile.verified ? P.success : isRejected ? P.danger : P.warning }]}>
                      {profile.verified ? t('सत्यापित', 'Verified', 'Verified') : isRejected ? t('अस्वीकृत', 'Rejected', 'Rejected') : t('सत्यापन लंबित', 'Pending', 'Pending')}
                    </Text>
                  </View>
                );
              })()}
            </View>
            <View style={s.idRow}>
              <Text style={s.kvLabel}>{t('आधार (Masked)', 'Aadhaar (Masked)', 'Aadhaar')}</Text>
              <Text style={s.idVal}>{cleanMaskedId(profile.aadhaarMasked) || '—'}</Text>
            </View>
            <View style={s.idRow}>
              <Text style={s.kvLabel}>{t('पैन (Masked)', 'PAN (Masked)', 'PAN')}</Text>
              <Text style={s.idVal}>{cleanMaskedId(profile.panMasked) || '—'}</Text>
            </View>
            <View style={s.privacyNote}>
              <SetuIcon name="lock" size={14} color={P.info} />
              <Text style={s.privacyText}>
                {t('पूर्ण ID व फाइलें कभी सार्वजनिक नहीं होतीं। केवल 5-मिनट हस्ताक्षरित लिंक से खुलती हैं।', 'Full IDs and files are never public. Previews use 5-minute signed links.', 'Full IDs kabhi public nahi hote — 5-min signed URL se open hote hain.')}
              </Text>
            </View>
          </View>

          {/* Consent & Alternatives */}
          <View style={s.card}>
            <View style={s.headLeft}>
              <SetuIcon name="file-check" size={17} color={P.indigo} />
              <Text style={s.cardTitle}>{t('KYC सहमति व विकल्प', 'ID Consent & Alternatives', 'KYC Consent')}</Text>
            </View>
            <Text style={s.itemSub}>
              {t('पूर्ण आधार अनिवार्य नहीं — मास्क्ड आधार, PAN, पासपोर्ट, DL या वोटर ID चुन सकते हैं।', 'Full Aadhaar is optional — choose Masked Aadhaar, PAN, Passport, DL, or Voter ID.', 'Full Aadhaar zaroori nahi — alternate ID choose kar sakte hain.')}
            </Text>
            <View style={s.chipWrap}>
              {ALT_ID_OPTIONS.map((opt) => (
                <TouchableOpacity key={opt.id} style={[s.chip, altIdType === opt.id && s.chipActive]} onPress={() => setAltIdType(opt.id)}>
                  <Text style={[s.chipText, altIdType === opt.id && s.chipTextActive]}>{trAssessor(language, opt.hi, opt.en, opt.hg)}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Switch value={consentAccepted} onValueChange={setConsentAccepted} trackColor={{ false: '#64748B', true: '#6366F1' }} thumbColor={consentAccepted ? '#FFFFFF' : '#CBD5E1'} />
              <Text style={[s.itemSub, { flex: 1 }]}>
                {t('मैं पहचान सत्यापन हेतु दस्तावेज़ समीक्षा की सहमति देता/देती हूँ।', 'I consent to private document review strictly for verification.', 'Main verification ke liye consent deta/deti hoon.')}
              </Text>
            </View>
            <TouchableOpacity style={s.primaryBtn} onPress={() => void handleSaveConsent()} disabled={saving}>
              <Text style={s.primaryBtnText}>{t('सहमति सहेजें', 'Save Consent', 'Save Consent')}</Text>
            </TouchableOpacity>
          </View>

          {/* Document Vault */}
          <View style={s.card}>
            <View style={s.headLeft}>
              <SetuIcon name="file-text" size={18} color={P.indigo} />
              <Text style={s.cardTitle}>{t('दस्तावेज़ वॉल्ट', 'Document Vault', 'Document Vault')}</Text>
            </View>
            {docRows.map((d, idx) => {
              const meta = d.status === 'MISSING' ? { label: t('बाकी', 'Missing', 'Missing'), color: P.textMuted, bg: P.surfaceAlt } : statusMeta(d.status, isHi);
              return (
                <View key={d.id || `${d.type}_${idx}`} style={s.docCard}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.itemTitle} numberOfLines={1}>{d.label}</Text>
                      {(d.name || d.expiry || d.note) && (
                        <Text style={s.itemSub} numberOfLines={2}>
                          {[d.name, d.expiry ? `Exp: ${d.expiry}` : '', d.note].filter(Boolean).join(' • ')}
                        </Text>
                      )}
                    </View>
                    <View style={[s.badge, { backgroundColor: meta.bg, flexShrink: 0 }]}>
                      <Text style={[s.badgeText, { color: meta.color }]}>{meta.label}</Text>
                    </View>
                  </View>
                  {Array.isArray(d.warnings) && d.warnings.map((w, wi) => (
                    <Text key={wi} style={s.warnText}>⚠ {w}</Text>
                  ))}
                  {d.id && (
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                      {d.hasFile && (
                        <TouchableOpacity style={s.miniBtn} disabled={uploading} onPress={() => void handlePreviewDoc(d.id!)}>
                          <SetuIcon name="eye" size={13} color={P.indigo} />
                          <Text style={s.miniBtnText}>{t('देखें', 'Preview', 'Preview')}</Text>
                        </TouchableOpacity>
                      )}
                      {(d.canModify || d.status === 'EXPIRED') && (
                        <TouchableOpacity style={s.miniBtn} disabled={uploading} onPress={() => void handleReplaceDoc(d.id!)}>
                          <SetuIcon name="upload" size={13} color={P.indigo} />
                          <Text style={s.miniBtnText}>{d.status === 'REJECTED' || d.status === 'EXPIRED' ? t('पुनः जमा करें', 'Resubmit', 'Resubmit') : t('बदलें', 'Replace', 'Replace')}</Text>
                        </TouchableOpacity>
                      )}
                      {d.canModify && (
                        <TouchableOpacity style={[s.miniBtn, { borderColor: P.danger, backgroundColor: P.dangerBg }]} disabled={uploading} onPress={() => void handleDeleteDoc(d.id!)}>
                          <SetuIcon name="trash" size={13} color={P.danger} />
                          <Text style={[s.miniBtnText, { color: P.danger }]}>{t('हटाएँ', 'Delete', 'Delete')}</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
                </View>
              );
            })}

            <View style={s.addBox}>
              <Text style={s.label}>{t('नया दस्तावेज़ अपलोड करें', 'Upload New Document', 'Upload Document')}</Text>
              <View style={s.chipWrap}>
                {DOC_TYPE_OPTIONS.map((dt) => (
                  <TouchableOpacity key={dt.id} style={[s.chip, docType === dt.id && s.chipActive]} onPress={() => setDocType(dt.id)}>
                    <Text style={[s.chipText, docType === dt.id && s.chipTextActive]}>{isHi ? dt.hi : dt.en}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={s.row2}>
                <View style={{ flex: 1, minWidth: 140, gap: 4 }}>
                  <Text style={s.label}>{t('शीर्षक (वैकल्पिक)', 'Title (optional)', 'Title')}</Text>
                  <TextInput style={s.input} value={docTitle} onChangeText={setDocTitle} placeholder={t('दस्तावेज़ का नाम', 'Document title', 'Title')} placeholderTextColor={P.textMuted} />
                </View>
                <View style={{ width: 132, minWidth: 118, gap: 4 }}>
                  <Text style={s.label}>{t('समाप्ति तिथि', 'Expiry Date', 'Expiry')}</Text>
                  <TextInput style={s.input} value={docExpiry} onChangeText={setDocExpiry} placeholder="YYYY-MM-DD" placeholderTextColor={P.textMuted} />
                </View>
              </View>
              <TouchableOpacity style={s.primaryBtn} onPress={() => void handleUploadDoc()} disabled={uploading}>
                {uploading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <SetuIcon name="upload" size={16} color="#FFFFFF" />
                    <Text style={s.primaryBtnText}>{t('फाइल चुनें (PDF/फोटो)', 'Choose & Upload (PDF / Image)', 'Upload File')}</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </>
      )}
    </View>
  );
};

function makeStyles(P: AssessorPalette) {
  return StyleSheet.create({
    card: { backgroundColor: P.white, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: P.border, gap: 10 },
    cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    headLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    cardTitle: { fontSize: 15, fontWeight: '800', color: P.navy },
    heroName: { fontSize: 16, fontWeight: '900', color: P.navy },
    linkText: { fontSize: 12, fontWeight: '800', color: P.indigo },
    avatarWrap: { position: 'relative', width: 54, height: 54 },
    avatarImg: { width: 54, height: 54, borderRadius: 14, borderWidth: 1, borderColor: P.border },
    avatarFallback: { width: 54, height: 54, borderRadius: 14, backgroundColor: '#4F46E5', alignItems: 'center', justifyContent: 'center' },
    avatarLetter: { color: '#FFFFFF', fontSize: 21, fontWeight: '900' },
    avatarEditDot: { position: 'absolute', bottom: -2, right: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: '#0F172A', borderWidth: 1.5, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
    checklistBox: { backgroundColor: P.bg, borderRadius: 12, padding: 11, borderWidth: 1, borderColor: P.border, gap: 6 },
    progressTrack: { height: 7, borderRadius: 999, backgroundColor: P.border, overflow: 'hidden' },
    progressFill: { height: 7, borderRadius: 999, backgroundColor: '#4F46E5' },
    missingChip: { backgroundColor: P.indigoSoft, borderWidth: 1, borderColor: P.indigoBorder, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    missingChipText: { fontSize: 11, fontWeight: '800', color: P.indigo },
    segBar: { flexDirection: 'row', backgroundColor: P.white, borderRadius: 12, padding: 4, borderWidth: 1, borderColor: P.border, gap: 4 },
    segBtn: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
    segBtnActive: { backgroundColor: '#4F46E5' },
    segText: { fontSize: 12, fontWeight: '700', color: P.textMuted },
    segTextActive: { color: '#FFFFFF', fontWeight: '800' },
    scopeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    scopeCard: { flex: 1, minWidth: 140, backgroundColor: P.bg, borderWidth: 1, borderColor: P.border, borderRadius: 10, padding: 10, gap: 2 },
    scopeCardActive: { backgroundColor: '#4F46E5', borderColor: '#4F46E5' },
    scopeTitle: { fontSize: 12, fontWeight: '800', color: P.navy },
    scopeSub: { fontSize: 11, color: P.textMuted },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    badgeText: { fontSize: 11, fontWeight: '800' },
    kvBox: { flex: 1, minWidth: 130, backgroundColor: P.bg, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: P.border },
    kvLabel: { fontSize: 11, fontWeight: '700', color: P.textMuted },
    kvVal: { fontSize: 13, fontWeight: '800', color: P.navy, marginTop: 2 },
    idRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: P.bg, borderRadius: 10, padding: 11, borderWidth: 1, borderColor: P.border, gap: 8 },
    idVal: { fontSize: 13, fontWeight: '900', color: P.navy, letterSpacing: 0.4 },
    privacyNote: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: P.infoBg, padding: 10, borderRadius: 10 },
    privacyText: { flex: 1, fontSize: 12, color: P.info, fontWeight: '600' },
    label: { fontSize: 12, fontWeight: '700', color: P.navy, marginTop: 2 },
    input: { backgroundColor: P.bg, borderWidth: 1, borderColor: P.border, borderRadius: 10, paddingHorizontal: 12, height: 40, fontSize: 13, color: P.text },
    textarea: { height: 74, textAlignVertical: 'top', paddingTop: 10 },
    row2: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: P.border, backgroundColor: P.bg },
    chipActive: { backgroundColor: '#4F46E5', borderColor: '#4F46E5' },
    chipText: { fontSize: 12, fontWeight: '700', color: P.navy },
    chipTextActive: { color: '#FFFFFF' },
    tagChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: P.indigoSoft, borderColor: P.indigoBorder, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, maxWidth: '100%' },
    tagChipText: { fontSize: 12, fontWeight: '700', color: P.indigo, flexShrink: 1 },
    listItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 11, borderRadius: 10, backgroundColor: P.bg, borderWidth: 1, borderColor: P.border },
    docCard: { gap: 6, padding: 11, borderRadius: 10, backgroundColor: P.bg, borderWidth: 1, borderColor: P.border },
    miniBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: P.indigoBorder, backgroundColor: P.indigoSoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
    miniBtnText: { fontSize: 11, fontWeight: '800', color: P.indigo },
    warnText: { fontSize: 11, color: P.warning, fontWeight: '700' },
    itemTitle: { fontSize: 13, fontWeight: '800', color: P.navy },
    itemSub: { fontSize: 12, color: P.textMuted, marginTop: 1, lineHeight: 17 },
    addBox: { gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: P.border },
    primaryBtn: { backgroundColor: '#4F46E5', height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
    primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
    secondaryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: P.indigoSoft, borderWidth: 1, borderColor: P.indigoBorder, height: 38, borderRadius: 10, paddingHorizontal: 14 },
    secondaryBtnText: { color: P.indigo, fontSize: 12, fontWeight: '800' },
  });
}
