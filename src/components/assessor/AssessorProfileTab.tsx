import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Switch,
  StyleSheet,
  Platform,
  Linking,
} from 'react-native';
import { Language } from '../../i18n/translations';
import { SetuIcon } from '../SetuIcon';
import { ApiService } from '../../services/api';
import { pickDocumentFile } from '../../utils/mediaPicker';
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
  SUGGESTED_ASSESSOR_SKILLS,
  cleanAssessorSkills,
  cleanMaskedId,
  computeProfileCompletion,
  docTypeDisplay,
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
  onProfileUpdated: (next: AssessorOwnerProfile) => void;
}

const ALT_ID_OPTIONS = [
  { id: 'MASKED_AADHAAR', en: 'Masked Aadhaar', hi: 'मास्क्ड आधार', hg: 'Masked Aadhaar' },
  { id: 'PAN', en: 'PAN', hi: 'पैन', hg: 'PAN' },
  { id: 'PASSPORT', en: 'Passport', hi: 'पासपोर्ट', hg: 'Passport' },
  { id: 'DRIVING_LICENCE', en: 'Driving Licence', hi: 'ड्राइविंग लाइसेंस', hg: 'DL' },
  { id: 'VOTER_ID', en: 'Voter ID', hi: 'वोटर ID', hg: 'Voter ID' },
];

export const AssessorProfileTab: React.FC<AssessorProfileTabProps> = ({
  profile,
  language,
  isDark,
  onProfileUpdated,
}) => {
  const P = useMemo(() => getAssessorPalette(isDark), [isDark]);
  const s = useMemo(() => makeStyles(P), [P]);
  const isHi = isHiLang(language);
  const t = (hi: string, en: string, hg?: string) => trAssessor(language, hi, en, hg);
  const completion = computeProfileCompletion(profile);

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [bio, setBio] = useState(profile.bio || '');
  const [city, setCity] = useState(profile.city || '');
  const [locality, setLocality] = useState(profile.locality || '');
  const [stateName, setStateName] = useState(profile.state || '');
  const [expYears, setExpYears] = useState(String(profile.experienceYears || 0));
  const [sectors, setSectors] = useState<string[]>(profile.sectors || []);
  const [skillInput, setSkillInput] = useState('');
  const [skills, setSkills] = useState<string[]>(() => cleanAssessorSkills(profile.skills || []));
  const [workModes, setWorkModes] = useState<string[]>(profile.workModes || ['DISTRICT']);
  const [preferredWorkScope, setPreferredWorkScope] = useState<string>(profile.preferredWorkScope || 'DISTRICT');

  const [consentAccepted, setConsentAccepted] = useState(Boolean(profile.aadhaarConsent?.accepted));
  const [altIdType, setAltIdType] = useState(profile.aadhaarConsent?.altIdType || 'PAN');

  const [qualifications, setQualifications] = useState<AssessorQualification[]>(profile.qualifications || []);
  const [newDegree, setNewDegree] = useState('');
  const [newInst, setNewInst] = useState('');
  const [newYear, setNewYear] = useState('');
  const [newSpec, setNewSpec] = useState('');

  const [certifications, setCertifications] = useState<AssessorCertification[]>(profile.certifications || []);
  const [newCertName, setNewCertName] = useState('');
  const [newCertIssuer, setNewCertIssuer] = useState('');
  const [newCertNo, setNewCertNo] = useState('');
  const [newCertExpiry, setNewCertExpiry] = useState('');

  const [workExp, setWorkExp] = useState<AssessorWorkExperience[]>(profile.workExperience || []);
  const [newProjTitle, setNewProjTitle] = useState('');
  const [newProjOrg, setNewProjOrg] = useState('');
  const [newProjSector, setNewProjSector] = useState('');
  const [newProjDuration, setNewProjDuration] = useState('');
  const [newProjSummary, setNewProjSummary] = useState('');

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
        bio: bio.trim(),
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
        showAppAlert(t('त्रुटि', 'Error', 'Error'), res?.error || t('सहेजा नहीं जा सका।', 'Could not save consent.', 'Save nahi hua.'));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddQualification = async () => {
    if (newDegree.trim().length < 2) {
      showAppAlert(t('योग्यता दर्ज करें', 'Qualification required', 'Degree daalein'), t('डिग्री का नाम लिखें।', 'Enter a degree or qualification name.', 'Degree name likhein.'));
      return;
    }
    const next = [...qualifications, { id: `qual_${Date.now()}`, degree: newDegree.trim(), institution: newInst.trim(), year: newYear.trim(), specialization: newSpec.trim() }];
    setQualifications(next);
    setNewDegree(''); setNewInst(''); setNewYear(''); setNewSpec('');
    await handleSaveCore({ qualifications: next });
  };

  const handleAddCertification = async () => {
    if (newCertName.trim().length < 2) {
      showAppAlert(t('प्रमाणपत्र नाम दर्ज करें', 'Certification required', 'Cert name daalein'), t('प्रमाणपत्र का नाम लिखें।', 'Enter certification name.', 'Certificate name likhein.'));
      return;
    }
    if (newCertExpiry.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(newCertExpiry.trim())) {
      showAppAlert(t('तिथि प्रारूप', 'Date format', 'Date format'), t('YYYY-MM-DD में लिखें।', 'Use YYYY-MM-DD format.', 'YYYY-MM-DD format use karein.'));
      return;
    }
    const next = [...certifications, { id: `cert_${Date.now()}`, name: newCertName.trim(), issuer: newCertIssuer.trim(), certNumber: newCertNo.trim(), expiryDate: newCertExpiry.trim() }];
    setCertifications(next);
    setNewCertName(''); setNewCertIssuer(''); setNewCertNo(''); setNewCertExpiry('');
    await handleSaveCore({ certifications: next });
  };

  const handleAddExperience = async () => {
    if (newProjTitle.trim().length < 2) {
      showAppAlert(t('प्रोजेक्ट नाम दर्ज करें', 'Project required', 'Project title daalein'), t('प्रोजेक्ट शीर्षक लिखें।', 'Enter project title.', 'Project title likhein.'));
      return;
    }
    const next = [...workExp, { id: `exp_${Date.now()}`, projectTitle: newProjTitle.trim(), organization: newProjOrg.trim(), sector: newProjSector.trim(), role: t('असेसर', 'Assessor', 'Assessor'), duration: newProjDuration.trim(), summary: newProjSummary.trim() }];
    setWorkExp(next);
    setNewProjTitle(''); setNewProjOrg(''); setNewProjSector(''); setNewProjDuration(''); setNewProjSummary('');
    await handleSaveCore({ workExperience: next });
  };

  const handleUploadDoc = async () => {
    if (docExpiry.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(docExpiry.trim())) {
      showAppAlert(t('तिथि प्रारूप', 'Date format', 'Date format'), t('YYYY-MM-DD में लिखें।', 'Use YYYY-MM-DD for expiry date.', 'YYYY-MM-DD use karein.'));
      return;
    }
    setUploading(true);
    try {
      const picked = await pickDocumentFile();
      if (!picked || !picked.base64) return;
      const up = await ApiService.uploadFile(picked.base64, picked.name, 'kyc', true);
      if (!up?.success) {
        showAppAlert(t('अपलोड विफल', 'Upload failed', 'Upload fail'), up?.error || t('फाइल अपलोड नहीं हुई।', 'Could not upload file.', 'Upload fail hua.'));
        return;
      }
      const fileRef = up.privateRef || up.filename;
      const saveRes = await ApiService.updateAssessorProfile({
        newDocument: {
          docType,
          title: docTitle.trim() || docTypeDisplay(docType, isHi),
          fileRef,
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
        showAppAlert(t('त्रुटि', 'Error', 'Error'), saveRes?.error || t('सहेजा नहीं जा सका।', 'Could not save document metadata.', 'Save fail hua.'));
      }
    } catch (e: any) {
      showAppAlert(t('त्रुटि', 'Error', 'Error'), e?.message || 'Upload failed.');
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
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.open(url, '_blank', 'noopener,noreferrer');
        } else {
          await Linking.openURL(url);
        }
      } else {
        showAppAlert(t('प्रीव्यू असफल', 'Preview unavailable', 'Preview fail'), res?.error || t('अस्थायी लिंक नहीं बन सका।', 'Could not generate temporary signed preview URL.', 'Preview URL fail hua.'));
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
        showAppAlert(t('त्रुटि', 'Error', 'Error'), res?.error || t('हटाया नहीं जा सका।', 'Could not delete document.', 'Delete fail hua.'));
      }
    } finally {
      setUploading(false);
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

  return (
    <View style={{ gap: 12 }}>
      {/* Identity & Privacy Summary */}
      <View style={s.card}>
        <View style={s.cardHead}>
          <View style={[s.headLeft, { flex: 1, minWidth: 120 }]}>
            <SetuIcon name="shield-check" size={18} color={P.indigo} />
            <Text style={s.cardTitle} numberOfLines={1}>{t('पहचान', 'Identity', 'Identity')}</Text>
          </View>
          <View style={[s.badge, { backgroundColor: profile.verified ? P.successBg : P.warningBg, flexShrink: 0 }]}>
            <Text style={[s.badgeText, { color: profile.verified ? P.success : P.warning }]}>
              {profile.verified ? t('सत्यापित', 'Verified', 'Verified') : t('लंबित', 'Pending', 'Pending')}
            </Text>
          </View>
        </View>
        <View style={s.gridRow}>
          <View style={s.kvBox}>
            <Text style={s.kvLabel}>{t('पूर्णता', 'Completion', 'Completion')}</Text>
            <Text style={s.kvVal}>{completion.percent}%</Text>
          </View>
          <View style={s.kvBox}>
            <Text style={s.kvLabel}>{t('आधार', 'Aadhaar', 'Aadhaar')}</Text>
            <Text style={s.kvVal} numberOfLines={1}>{cleanMaskedId(profile.aadhaarMasked) || '—'}</Text>
          </View>
          <View style={s.kvBox}>
            <Text style={s.kvLabel}>{t('पैन', 'PAN', 'PAN')}</Text>
            <Text style={s.kvVal} numberOfLines={1}>{cleanMaskedId(profile.panMasked) || '—'}</Text>
          </View>
        </View>
        <View style={s.privacyNote}>
          <SetuIcon name="lock" size={14} color={P.info} />
          <Text style={s.privacyText}>
            {t(
              'ID व निजी फाइलें सार्वजनिक रूप से छिपी हैं और केवल 5-मिनट के हस्ताक्षरित लिंक से खुलती हैं।',
              'Private IDs and documents are hidden publicly and served only via 5-minute signed links.',
              'Private IDs publicly hidden hain — sirf 5-min signed URL se open hote hain.'
            )}
          </Text>
        </View>
      </View>

      {/* Lawful Necessity, Consent & Alternative IDs */}
      <View style={s.card}>
        <View style={s.headLeft}>
          <SetuIcon name="file-check" size={17} color={P.indigo} />
          <Text style={s.cardTitle}>{t('KYC सहमति व विकल्प', 'KYC Consent & Alternatives', 'KYC Consent')}</Text>
        </View>
        <Text style={s.itemSub}>
          {t(
            'पहचान सत्यापन केवल धोखाधड़ी रोकने व क्लाइंट विश्वास हेतु है। आप पूर्ण आधार के बजाय मास्क्ड आधार, PAN, पासपोर्ट, ड्राइविंग लाइसेंस या वोटर ID चुन सकते हैं।',
            'Identity verification is used strictly for anti-fraud & client trust. You may use Masked Aadhaar, PAN, Passport, Driving Licence, or Voter ID instead of full Aadhaar.',
            'Verification sirf anti-fraud ke liye hai. Full Aadhaar zaroori nahi — Masked Aadhaar, PAN, Passport, DL ya Voter ID use kar sakte hain.'
          )}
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
            {t('मैं पहचान सत्यापन हेतु दस्तावेज़ प्रसंस्करण की सहमति देता/देती हूँ।', 'I consent to private document review strictly for verification.', 'Main verification ke liye consent deta/deti hoon.')}
          </Text>
        </View>
        <TouchableOpacity style={s.secondaryBtn} onPress={() => void handleSaveConsent()} disabled={saving}>
          <Text style={s.secondaryBtnText}>{t('सहमति सहेजें', 'Save Consent', 'Save Consent')}</Text>
        </TouchableOpacity>
      </View>

      {/* Core Bio, Location & Work Modes */}
      <View style={s.card}>
        <Text style={s.cardTitle}>{t('स्थान और कार्य प्राथमिकता', 'Location and Work Preferences', 'Location & Work')}</Text>
        <Text style={s.label}>{t('सारांश', 'Professional Summary', 'Summary')}</Text>
        <TextInput style={[s.input, s.textarea]} multiline value={bio} onChangeText={setBio} placeholder={t('ऑडिट और मूल्यांकन अनुभव लिखें', 'Summarize your audit and assessment expertise', 'Audit experience likhein')} placeholderTextColor={P.textMuted} />
        <View style={s.row2}>
          <View style={{ flex: 1, minWidth: 120 }}>
            <Text style={s.label}>{t('शहर', 'City', 'City')}</Text>
            <TextInput style={s.input} value={city} onChangeText={setCity} placeholder="Bhopal" placeholderTextColor={P.textMuted} />
          </View>
          <View style={{ flex: 1, minWidth: 120 }}>
            <Text style={s.label}>{t('राज्य', 'State', 'State')}</Text>
            <TextInput style={s.input} value={stateName} onChangeText={setStateName} placeholder="Madhya Pradesh" placeholderTextColor={P.textMuted} />
          </View>
        </View>
        <View style={s.row2}>
          <View style={{ flex: 1, minWidth: 120 }}>
            <Text style={s.label}>{t('क्षेत्र', 'Locality', 'Area')}</Text>
            <TextInput style={s.input} value={locality} onChangeText={setLocality} placeholder={t('इलाका', 'Area', 'Area')} placeholderTextColor={P.textMuted} />
          </View>
          <View style={{ flex: 1, minWidth: 120 }}>
            <Text style={s.label}>{t('अनुभव (वर्ष)', 'Experience (Years)', 'Exp (Years)')}</Text>
            <TextInput style={s.input} keyboardType="numeric" value={expYears} onChangeText={(v) => setExpYears(v.replace(/\D/g, '').slice(0, 2))} />
          </View>
        </View>
        <Text style={s.label}>{t('कार्य दायरा', 'Preferred Work Scope', 'Work Scope')}</Text>
        <View style={s.chipWrap}>
          {(['DISTRICT', 'STATE', 'PAN_INDIA', 'REMOTE'] as const).map((m) => {
            const active = workModes.includes(m) || preferredWorkScope === m;
            return (
              <TouchableOpacity key={m} style={[s.chip, active && s.chipActive]} onPress={() => { toggleWorkMode(m); setPreferredWorkScope(m); }}>
                <Text style={[s.chipText, active && s.chipTextActive]}>{workModeLabel(m, isHi)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={s.label}>{t('सेक्टर', 'Sectors', 'Sectors')}</Text>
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
        <Text style={s.label}>{t('कौशल', 'Skills', 'Skills')}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput style={[s.input, { flex: 1 }]} value={skillInput} onChangeText={setSkillInput} placeholder={t('कौशल लिखें', 'Add skill', 'Add skill')} placeholderTextColor={P.textMuted} />
          <TouchableOpacity style={s.secondaryBtn} onPress={() => { const sk = skillInput.trim(); if (!sk || skills.some((x) => x.toLowerCase() === sk.toLowerCase())) return; setSkills((prev) => [...prev, sk]); setSkillInput(''); }}>
            <SetuIcon name="plus" size={16} color={P.indigo} />
            <Text style={s.secondaryBtnText}>{t('जोड़ें', 'Add', 'Add')}</Text>
          </TouchableOpacity>
        </View>
        <View style={[s.chipWrap, { marginTop: 4 }]}>
          {SUGGESTED_ASSESSOR_SKILLS.filter((sg) => !skills.some((x) => x.toLowerCase() === sg.toLowerCase())).slice(0, 6).map((sg) => (
            <TouchableOpacity key={sg} style={s.chip} onPress={() => setSkills((prev) => [...prev, sg])}>
              <Text style={s.chipText}>+ {sg}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {skills.length > 0 && (
          <View style={[s.chipWrap, { marginTop: 4 }]}>
            {skills.map((sk) => (
              <TouchableOpacity key={sk} style={[s.tagChip, { maxWidth: '100%' }]} onPress={() => setSkills((prev) => prev.filter((x) => x !== sk))}>
                <Text style={[s.tagChipText, { flexShrink: 1 }]} numberOfLines={1}>{sk}</Text>
                <SetuIcon name="x" size={12} color={P.indigo} />
              </TouchableOpacity>
            ))}
          </View>
        )}
        <TouchableOpacity style={[s.primaryBtn, { marginTop: 8 }]} onPress={() => void handleSaveCore()} disabled={saving}>
          {saving ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={s.primaryBtnText}>{t('बदलाव सहेजें', 'Save Changes', 'Save Changes')}</Text>}
        </TouchableOpacity>
      </View>

      {/* Qualifications */}
      <View style={s.card}>
        <View style={s.headLeft}>
          <SetuIcon name="award" size={18} color={P.indigo} />
          <Text style={s.cardTitle}>{t('शैक्षणिक योग्यता', 'Qualifications', 'Qualifications')}</Text>
        </View>
        {qualifications.length === 0 && profile.qualification ? (
          <View style={s.listItem}><Text style={s.itemTitle}>{profile.qualification}</Text></View>
        ) : null}
        {qualifications.map((q) => (
          <View key={q.id} style={s.listItem}>
            <View style={{ flex: 1 }}>
              <Text style={s.itemTitle}>{q.degree}</Text>
              <Text style={s.itemSub}>{[q.institution, q.specialization, q.year].filter(Boolean).join(' • ')}</Text>
            </View>
            <TouchableOpacity onPress={() => setQualifications((prev) => prev.filter((x) => x.id !== q.id))}>
              <SetuIcon name="trash" size={15} color={P.danger} />
            </TouchableOpacity>
          </View>
        ))}
        <View style={s.addBox}>
          <View style={s.row2}>
            <TextInput style={[s.input, { flex: 1, minWidth: 120 }]} value={newDegree} onChangeText={setNewDegree} placeholder={t('डिग्री', 'Degree', 'Degree')} placeholderTextColor={P.textMuted} />
            <TextInput style={[s.input, { width: 88 }]} value={newYear} onChangeText={setNewYear} placeholder={t('वर्ष', 'Year', 'Year')} keyboardType="numeric" placeholderTextColor={P.textMuted} />
          </View>
          <View style={s.row2}>
            <TextInput style={[s.input, { flex: 1, minWidth: 120 }]} value={newInst} onChangeText={setNewInst} placeholder={t('संस्थान', 'Institution', 'College')} placeholderTextColor={P.textMuted} />
            <TextInput style={[s.input, { flex: 1, minWidth: 120 }]} value={newSpec} onChangeText={setNewSpec} placeholder={t('विशेषज्ञता', 'Specialization', 'Branch')} placeholderTextColor={P.textMuted} />
          </View>
          <TouchableOpacity style={s.secondaryBtn} onPress={() => void handleAddQualification()}>
            <SetuIcon name="plus" size={15} color={P.indigo} />
            <Text style={s.secondaryBtnText}>{t('योग्यता जोड़ें', 'Add Qualification', 'Add Qualification')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Certifications */}
      <View style={s.card}>
        <View style={s.headLeft}>
          <SetuIcon name="file-check" size={18} color={P.indigo} />
          <Text style={s.cardTitle}>{t('प्रमाणपत्र', 'Certifications', 'Certifications')}</Text>
        </View>
        {certifications.map((ct) => (
          <View key={ct.id} style={s.listItem}>
            <View style={{ flex: 1 }}>
              <Text style={s.itemTitle}>{ct.name}</Text>
              <Text style={s.itemSub}>{[ct.issuer, ct.certNumber, ct.expiryDate ? `${t('समाप्ति', 'Exp', 'Exp')}: ${ct.expiryDate}` : ''].filter(Boolean).join(' • ')}</Text>
            </View>
            <TouchableOpacity onPress={() => setCertifications((prev) => prev.filter((x) => x.id !== ct.id))}>
              <SetuIcon name="trash" size={15} color={P.danger} />
            </TouchableOpacity>
          </View>
        ))}
        <View style={s.addBox}>
          <TextInput style={s.input} value={newCertName} onChangeText={setNewCertName} placeholder={t('प्रमाणपत्र नाम', 'Certification name (e.g. ToA)', 'Cert name')} placeholderTextColor={P.textMuted} />
          <View style={s.row2}>
            <TextInput style={[s.input, { flex: 1, minWidth: 120 }]} value={newCertIssuer} onChangeText={setNewCertIssuer} placeholder={t('जारीकर्ता', 'Issuer', 'Issuer')} placeholderTextColor={P.textMuted} />
            <TextInput style={[s.input, { flex: 1, minWidth: 120 }]} value={newCertNo} onChangeText={setNewCertNo} placeholder={t('क्रमांक', 'Certificate ID', 'Cert ID')} placeholderTextColor={P.textMuted} />
          </View>
          <TextInput style={s.input} value={newCertExpiry} onChangeText={setNewCertExpiry} placeholder="Expiry YYYY-MM-DD" placeholderTextColor={P.textMuted} />
          <TouchableOpacity style={s.secondaryBtn} onPress={() => void handleAddCertification()}>
            <SetuIcon name="plus" size={15} color={P.indigo} />
            <Text style={s.secondaryBtnText}>{t('प्रमाणपत्र जोड़ें', 'Add Certification', 'Add Cert')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Project-Wise Experience */}
      <View style={s.card}>
        <View style={s.headLeft}>
          <SetuIcon name="briefcase" size={18} color={P.indigo} />
          <Text style={s.cardTitle}>{t('प्रोजेक्ट अनुभव', 'Project Experience', 'Projects')}</Text>
        </View>
        {workExp.length === 0 && profile.projects ? (
          <View style={s.listItem}><Text style={s.itemSub}>{profile.projects}</Text></View>
        ) : null}
        {workExp.map((w) => (
          <View key={w.id} style={s.listItem}>
            <View style={{ flex: 1 }}>
              <Text style={s.itemTitle}>{w.projectTitle}</Text>
              <Text style={s.itemSub}>{[w.organization, w.sector, w.duration].filter(Boolean).join(' • ')}</Text>
              {Boolean(w.summary) && <Text style={[s.itemSub, { marginTop: 2 }]}>{w.summary}</Text>}
            </View>
            <TouchableOpacity onPress={() => setWorkExp((prev) => prev.filter((x) => x.id !== w.id))}>
              <SetuIcon name="trash" size={15} color={P.danger} />
            </TouchableOpacity>
          </View>
        ))}
        <View style={s.addBox}>
          <TextInput style={s.input} value={newProjTitle} onChangeText={setNewProjTitle} placeholder={t('प्रोजेक्ट नाम', 'Project title', 'Project title')} placeholderTextColor={P.textMuted} />
          <View style={s.row2}>
            <TextInput style={[s.input, { flex: 1, minWidth: 120 }]} value={newProjOrg} onChangeText={setNewProjOrg} placeholder={t('संस्था', 'Organization', 'Organization')} placeholderTextColor={P.textMuted} />
            <TextInput style={[s.input, { flex: 1, minWidth: 120 }]} value={newProjSector} onChangeText={setNewProjSector} placeholder={t('सेक्टर', 'Sector', 'Sector')} placeholderTextColor={P.textMuted} />
          </View>
          <TextInput style={s.input} value={newProjDuration} onChangeText={setNewProjDuration} placeholder={t('अवधि', 'Duration (e.g. Jan - Jun 2026)', 'Duration')} placeholderTextColor={P.textMuted} />
          <TextInput style={[s.input, s.textarea]} multiline value={newProjSummary} onChangeText={setNewProjSummary} placeholder={t('कार्य विवरण', 'Outcome and scope summary', 'Summary')} placeholderTextColor={P.textMuted} />
          <TouchableOpacity style={s.secondaryBtn} onPress={() => void handleAddExperience()}>
            <SetuIcon name="plus" size={15} color={P.indigo} />
            <Text style={s.secondaryBtnText}>{t('अनुभव जोड़ें', 'Add Project', 'Add Project')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Secure Document Vault (Preview / Replace / Resubmit / Delete / Warnings) */}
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
                      {[d.name, d.expiry ? `${t('समाप्ति', 'Exp', 'Exp')}: ${d.expiry}` : '', d.note].filter(Boolean).join(' • ')}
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
          <Text style={s.label}>{t('प्रकार', 'Type', 'Type')}</Text>
          <View style={s.chipWrap}>
            {DOC_TYPE_OPTIONS.map((dt) => (
              <TouchableOpacity key={dt.id} style={[s.chip, docType === dt.id && s.chipActive]} onPress={() => setDocType(dt.id)}>
                <Text style={[s.chipText, docType === dt.id && s.chipTextActive]}>{isHi ? dt.hi : dt.en}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={s.row2}>
            <TextInput style={[s.input, { flex: 1, minWidth: 120 }]} value={docTitle} onChangeText={setDocTitle} placeholder={t('शीर्षक', 'Document title', 'Doc title')} placeholderTextColor={P.textMuted} />
            <TextInput style={[s.input, { width: 130 }]} value={docExpiry} onChangeText={setDocExpiry} placeholder="YYYY-MM-DD" placeholderTextColor={P.textMuted} />
          </View>
          <TouchableOpacity style={s.primaryBtn} onPress={() => void handleUploadDoc()} disabled={uploading}>
            {uploading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <SetuIcon name="upload" size={16} color="#FFFFFF" />
                <Text style={s.primaryBtnText}>{t('फाइल अपलोड करें (PDF/फोटो)', 'Upload Document (PDF or Image)', 'Upload Doc')}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

function makeStyles(P: AssessorPalette) {
  return StyleSheet.create({
    card: { backgroundColor: P.white, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: P.border, gap: 10 },
    cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    headLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    cardTitle: { fontSize: 15, fontWeight: '800', color: P.navy },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    badgeText: { fontSize: 11, fontWeight: '800' },
    gridRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    kvBox: { flex: 1, minWidth: 115, backgroundColor: P.bg, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: P.border },
    kvLabel: { fontSize: 11, fontWeight: '700', color: P.textMuted },
    kvVal: { fontSize: 13, fontWeight: '800', color: P.navy, marginTop: 2 },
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
    tagChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: P.indigoSoft, borderColor: P.indigoBorder, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    tagChipText: { fontSize: 12, fontWeight: '700', color: P.indigo },
    listItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 10, borderRadius: 10, backgroundColor: P.bg, borderWidth: 1, borderColor: P.border },
    docCard: { gap: 6, padding: 10, borderRadius: 10, backgroundColor: P.bg, borderWidth: 1, borderColor: P.border },
    miniBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: P.indigoBorder, backgroundColor: P.indigoSoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
    miniBtnText: { fontSize: 11, fontWeight: '800', color: P.indigo },
    warnText: { fontSize: 11, color: P.warning, fontWeight: '700' },
    itemTitle: { fontSize: 13, fontWeight: '800', color: P.navy },
    itemSub: { fontSize: 12, color: P.textMuted, marginTop: 1, lineHeight: 17 },
    addBox: { gap: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: P.border },
    primaryBtn: { backgroundColor: '#4F46E5', height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
    primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
    secondaryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: P.indigoSoft, borderWidth: 1, borderColor: P.indigoBorder, height: 38, borderRadius: 10, paddingHorizontal: 14 },
    secondaryBtnText: { color: P.indigo, fontSize: 12, fontWeight: '800' },
  });
}
