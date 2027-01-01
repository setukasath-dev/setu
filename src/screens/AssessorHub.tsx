import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  Image,
  ActivityIndicator,
  StyleSheet,
  useWindowDimensions,
  RefreshControl,
} from 'react-native';
import { Contractor, JobPostItem } from '../data/mockData';
import { Language } from '../i18n/translations';
import { ApiService } from '../services/api';
import { SetuIcon, SetuIconName } from '../components/SetuIcon';
import { showAppAlert, showAppToast } from '../utils/appAlert';
import {
  ASSESSOR_PALETTE as P,
  AssessorAssignment,
  AssessorOwnerProfile,
  AssessorPaymentsData,
  AssessorTabId,
  cleanAssessorBio,
  cleanAssessorSkills,
  cleanMaskedId,
  computeProfileCompletion,
  evaluateAssessorJobMatch,
  fmtInr,
  isAssessorJob,
  isHiLang,
  statusMeta,
  workModeLabel,
} from '../components/assessor/assessorTypes';
import { AssessorProfileTab } from '../components/assessor/AssessorProfileTab';
import { AssessorMarketplaceTab } from '../components/assessor/AssessorMarketplaceTab';
import { AssessorAssignmentsTab } from '../components/assessor/AssessorAssignmentsTab';
import { AssessorPaymentsTab } from '../components/assessor/AssessorPaymentsTab';

interface AssessorHubProps {
  contractor: Contractor;
  language?: Language;
  onUpdateContractorProfile?: (updated: Partial<Contractor>) => void;
  onOpenAiHelper?: (prompt?: string) => void;
}

function buildFallbackProfile(c: Contractor): AssessorOwnerProfile {
  return {
    id: c.id,
    name: c.name || '',
    category: c.category || 'audit_assessment',
    subCategory: c.subCategory || '',
    specialtyHindi: c.specialtyHindi || '',
    avatar: c.avatar || '',
    bio: cleanAssessorBio(c.bio || '', (c as any).qualification || '', Number(c.experienceYears) || 0),
    city: c.city || '',
    locality: c.locality || '',
    state: (c as any).state || '',
    preferredWorkScope: (c as any).preferredWorkScope || 'DISTRICT',
    workModes: Array.isArray((c as any).workModes) && (c as any).workModes.length > 0 ? (c as any).workModes : ['DISTRICT'],
    experienceYears: Number(c.experienceYears) || 0,
    available: c.available !== false,
    verified: Boolean(c.verified),
    moderationStatus: String((c as any).moderationStatus || (c.verified ? 'APPROVED' : 'PENDING')),
    rating: Number(c.rating) || 0,
    reviewsCount: Number(c.reviewsCount) || 0,
    jobsCompleted: Number(c.jobsCompleted) || 0,
    qualification: (c as any).qualification || '',
    qualifications: Array.isArray((c as any).qualifications) ? (c as any).qualifications : [],
    certifications: Array.isArray((c as any).certifications) ? (c as any).certifications : [],
    sectors: Array.isArray((c as any).sectors) ? (c as any).sectors : [],
    skills: cleanAssessorSkills(Array.isArray(c.skills) ? c.skills : []),
    projects: (c as any).projects || '',
    workExperience: Array.isArray((c as any).workExperience) ? (c as any).workExperience : [],
    portfolioPhotos: Array.isArray(c.portfolioPhotos) ? c.portfolioPhotos : [],
    resumeUrl: (c as any).resumeUrl ? 'UPLOADED' : '',
    panMasked: (c as any).panNumber ? `XXXXXX${String((c as any).panNumber).slice(-4)}` : '',
    aadhaarMasked: cleanMaskedId((c as any).aadhaarNumber || ''),
    hasDob: Boolean((c as any).dob),
    hasBankOrUpi: Boolean(c.bankAccount || c.upiId),
    assessorDocuments: Array.isArray((c as any).assessorDocuments) ? (c as any).assessorDocuments : [],
    legacyDocs: {
      hasResume: Boolean((c as any).resumeUrl),
      hasPan: Boolean((c as any).panDocUrl || (c as any).panNumber),
      hasAadhaar: Boolean((c as any).aadhaarDocRef || (c as any).aadhaarNumber),
      hasDegree: Boolean((c as any).degreeMarksheetUrl),
    },
  };
}

export const AssessorHub: React.FC<AssessorHubProps> = ({
  contractor,
  language = 'en',
  onUpdateContractorProfile,
  onOpenAiHelper,
}) => {
  const isHi = isHiLang(language);
  const t = (hi: string, en: string) => (isHi ? hi : en);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 960;

  const [tab, setTab] = useState<AssessorTabId>('DASHBOARD');
  const [profile, setProfile] = useState<AssessorOwnerProfile>(() => buildFallbackProfile(contractor));
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [jobs, setJobs] = useState<JobPostItem[]>([]);
  const [assignments, setAssignments] = useState<AssessorAssignment[]>([]);
  const [payments, setPayments] = useState<AssessorPaymentsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [togglingAvail, setTogglingAvail] = useState(false);

  const loadAll = useCallback(async (isPull = false) => {
    if (isPull) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');
    try {
      const [profRes, jobsRes, asgRes, payRes] = await Promise.all([
        ApiService.getAssessorProfile().catch(() => null),
        ApiService.getJobs({ category: 'all' }).catch(() => null),
        ApiService.getAssessorAssignments().catch(() => null),
        ApiService.getAssessorPayments().catch(() => null),
      ]);
      if (profRes?.success && profRes.profile) {
        setProfile(profRes.profile);
        setProfileLoaded(true);
      }
      if (jobsRes?.success && Array.isArray(jobsRes.data)) setJobs(jobsRes.data);
      if (asgRes?.success && Array.isArray(asgRes.data)) setAssignments(asgRes.data);
      if (payRes?.success) setPayments(payRes);
      if (!profRes?.success && !jobsRes?.success && !asgRes?.success) {
        setErrorMsg(t('डेटा लोड नहीं हो सका। पुनः प्रयास करें।', 'Unable to sync assessor workspace. Please retry.'));
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contractor.id]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadAll(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [loadAll]);

  const handleToggleAvailability = async (val: boolean) => {
    setTogglingAvail(true);
    const prev = profile.available;
    setProfile((p) => ({ ...p, available: val }));
    try {
      const res = await ApiService.updateAssessorProfile({ available: val });
      if (res?.success && res.profile) {
        setProfile(res.profile);
        onUpdateContractorProfile?.({ available: val });
        showAppToast(val ? t('अब उपलब्ध हैं', 'Now available') : t('अनुपलब्ध सेट किया गया', 'Marked unavailable'), '', 'info');
      } else {
        setProfile((p) => ({ ...p, available: prev }));
        showAppAlert(t('त्रुटि', 'Error'), res?.error || t('उपलब्धता अपडेट नहीं हो सकी।', 'Could not update availability.'));
      }
    } finally {
      setTogglingAvail(false);
    }
  };

  const completion = useMemo(() => computeProfileCompletion(profile), [profile]);
  const matchedJobsCount = useMemo(
    () =>
      jobs.filter((j) => isAssessorJob(j) && evaluateAssessorJobMatch(j as any, profile, isHi).eligible).length,
    [jobs, profile, isHi]
  );
  const activeCount = useMemo(
    () => assignments.filter((a) => ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'REVISION_REQUESTED', 'SUBMITTED', 'UNDER_REVIEW'].includes(a.status)).length,
    [assignments]
  );
  const completedCount = useMemo(
    () => assignments.filter((a) => a.status === 'COMPLETED').length,
    [assignments]
  );

  const navItems: { id: AssessorTabId; icon: SetuIconName; label: string; badge?: number }[] = [
    { id: 'DASHBOARD', icon: 'layout-dashboard', label: t('डैशबोर्ड', 'Dashboard') },
    { id: 'MARKETPLACE', icon: 'briefcase', label: t('अवसर', 'Jobs'), badge: matchedJobsCount || undefined },
    { id: 'ASSIGNMENTS', icon: 'clipboard-list', label: t('असाइनमेंट', 'Assignments'), badge: activeCount || undefined },
    { id: 'PAYMENTS', icon: 'wallet', label: t('भुगतान', 'Payments') },
    { id: 'PROFILE', icon: 'user', label: t('प्रोफाइल', 'Profile') },
  ];

  const handleAssignmentUpdate = (next: AssessorAssignment) => {
    setAssignments((prev) => {
      const exists = prev.some((x) => x.id === next.id);
      return exists ? prev.map((x) => (x.id === next.id ? next : x)) : [next, ...prev];
    });
    void ApiService.getAssessorPayments().then((r) => {
      if (r?.success) setPayments(r);
    }).catch(() => {});
  };

  const renderMainContent = () => {
    if (tab === 'MARKETPLACE') {
      return (
        <AssessorMarketplaceTab
          profile={profile}
          jobs={jobs}
          assignments={assignments}
          loading={loading}
          isHi={isHi}
          onRefresh={() => loadAll(true)}
          onApplied={handleAssignmentUpdate}
        />
      );
    }
    if (tab === 'ASSIGNMENTS') {
      return (
        <AssessorAssignmentsTab
          assignments={assignments}
          loading={loading}
          isHi={isHi}
          onUpdated={handleAssignmentUpdate}
        />
      );
    }
    if (tab === 'PAYMENTS') {
      return <AssessorPaymentsTab data={payments} loading={loading} isHi={isHi} />;
    }
    if (tab === 'PROFILE') {
      return (
        <AssessorProfileTab
          key={profileLoaded ? `loaded_${profile.id}` : `fallback_${profile.id}`}
          profile={profile}
          isHi={isHi}
          onProfileUpdated={(next) => {
            setProfile(next);
            onUpdateContractorProfile?.({
              available: next.available,
              city: next.city,
              locality: next.locality,
              experienceYears: next.experienceYears,
              bio: next.bio,
              qualification: next.qualification,
              preferredWorkScope: next.preferredWorkScope as any,
              state: next.state,
            });
          }}
        />
      );
    }

    // COMPACT OVERVIEW DASHBOARD
    return (
      <View style={{ gap: 14 }}>
        {Boolean(errorMsg) && (
          <View style={s.errBanner}>
            <SetuIcon name="alert" size={16} color={P.danger} />
            <Text style={s.errText}>{errorMsg}</Text>
            <TouchableOpacity onPress={() => void loadAll(false)}>
              <Text style={s.retryText}>{t('पुनः प्रयास', 'Retry')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Verification & Profile Hero Card */}
        <View style={s.heroCard}>
          <View style={s.heroTop}>
            {profile.avatar ? (
              <Image source={{ uri: profile.avatar }} style={s.avatarImg} />
            ) : (
              <View style={s.avatarBox}>
                <Text style={s.avatarLetter}>{(profile.name || 'A').trim().charAt(0).toUpperCase()}</Text>
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.heroName} numberOfLines={1}>{profile.name}</Text>
              <Text style={s.heroSub} numberOfLines={1}>
                {[profile.qualification || t('स्वतंत्र असेसर', 'Independent Assessor'), profile.city, workModeLabel(profile.preferredWorkScope, isHi)].filter(Boolean).join(' • ')}
              </Text>
              <View style={s.badgeRow}>
                <View style={[s.statusPill, { backgroundColor: profile.verified ? P.successBg : P.warningBg }]}>
                  <SetuIcon name={profile.verified ? 'shield-check' : 'clock'} size={12} color={profile.verified ? P.success : P.warning} />
                  <Text style={[s.statusPillText, { color: profile.verified ? P.success : P.warning }]}>
                    {profile.verified ? t('सत्यापित असेसर', 'Verified Assessor') : t('सत्यापन लंबित', 'Verification Pending')}
                  </Text>
                </View>
              </View>
            </View>
            <View style={s.availBox}>
              <Text style={s.availLabel}>{profile.available ? t('उपलब्ध', 'Available') : t('व्यस्त', 'Busy')}</Text>
              <Switch
                value={profile.available}
                disabled={togglingAvail}
                onValueChange={(v) => void handleToggleAvailability(v)}
                trackColor={{ false: '#CBD5E1', true: '#A5B4FC' }}
                thumbColor={profile.available ? P.indigo : '#64748B'}
              />
            </View>
          </View>

          {/* Profile Completion Bar */}
          <View style={s.progressWrap}>
            <View style={s.progressHead}>
              <Text style={s.progressLabel}>{t('प्रोफाइल पूर्णता', 'Profile Completion')}</Text>
              <Text style={s.progressPct}>{completion.percent}%</Text>
            </View>
            <View style={s.progressTrack}>
              <View style={[s.progressFill, { width: `${completion.percent}%` as any }]} />
            </View>
            {completion.missing.length > 0 && (
              <TouchableOpacity onPress={() => setTab('PROFILE')}>
                <Text style={s.completeLink}>
                  {t('पूरा करें', 'Complete')}: {completion.missing.slice(0, 3).join(', ')} →
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* 5 Real KPIs */}
        {loading ? (
          <View style={s.loadingBox}>
            <ActivityIndicator color={P.indigo} size="small" />
          </View>
        ) : (
          <View style={s.kpiGrid}>
            <TouchableOpacity style={s.kpiCard} onPress={() => setTab('MARKETPLACE')}>
              <SetuIcon name="briefcase" size={18} color={P.indigo} />
              <Text style={s.kpiVal}>{matchedJobsCount}</Text>
              <Text style={s.kpiLabel}>{t('मेल खाते अवसर', 'Matched Jobs')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.kpiCard} onPress={() => setTab('ASSIGNMENTS')}>
              <SetuIcon name="clipboard-list" size={18} color={P.info} />
              <Text style={s.kpiVal}>{activeCount}</Text>
              <Text style={s.kpiLabel}>{t('सक्रिय असाइनमेंट', 'Active')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.kpiCard} onPress={() => setTab('ASSIGNMENTS')}>
              <SetuIcon name="check-circle" size={18} color={P.success} />
              <Text style={s.kpiVal}>{completedCount}</Text>
              <Text style={s.kpiLabel}>{t('पूर्ण असाइनमेंट', 'Completed')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.kpiCard} onPress={() => setTab('PAYMENTS')}>
              <SetuIcon name="trending-up" size={18} color={P.success} />
              <Text style={s.kpiVal}>{fmtInr(payments?.summary.totalEarned || 0)}</Text>
              <Text style={s.kpiLabel}>{t('सत्यापित आय', 'Total Earnings')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.kpiCard} onPress={() => setTab('PAYMENTS')}>
              <SetuIcon name="clock" size={18} color={P.warning} />
              <Text style={s.kpiVal}>{fmtInr(payments?.summary.pendingSettlement || 0)}</Text>
              <Text style={s.kpiLabel}>{t('लंबित भुगतान', 'Pending Payments')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Recent Assignments (compact, single clean CTA) */}
        <View style={s.card}>
          <View style={s.cardHead}>
            <Text style={s.cardTitle}>{t('हालिया असाइनमेंट', 'Recent Assignments')}</Text>
            <TouchableOpacity onPress={() => setTab('ASSIGNMENTS')}>
              <Text style={s.linkText}>{t('सभी देखें', 'View all')}</Text>
            </TouchableOpacity>
          </View>
          {assignments.length === 0 ? (
            <View style={s.emptyInner}>
              <SetuIcon name="briefcase" size={24} color={P.textMuted} />
              <Text style={s.emptySub}>{t('अभी कोई असाइनमेंट नहीं है।', 'No assignments yet.')}</Text>
              <TouchableOpacity style={s.primaryBtn} onPress={() => setTab('MARKETPLACE')}>
                <Text style={s.primaryBtnText}>{t('अवसर देखें', 'Browse Marketplace')}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            assignments.slice(0, 4).map((a) => {
              const meta = statusMeta(a.status, isHi);
              return (
                <TouchableOpacity key={a.id} style={s.rowItem} onPress={() => setTab('ASSIGNMENTS')}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.rowTitle} numberOfLines={1}>{a.jobTitle}</Text>
                    <Text style={s.rowSub} numberOfLines={1}>{[a.location, a.startDate].filter(Boolean).join(' • ')}</Text>
                  </View>
                  <View style={[s.statusPill, { backgroundColor: meta.bg }]}>
                    <Text style={[s.statusPillText, { color: meta.color }]}>{meta.label}</Text>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={[s.shell, isDesktop && s.shellDesktop]}>
      {/* Desktop Left Sidebar */}
      {isDesktop && (
        <View style={s.sidebar}>
          <View style={s.brandBox}>
            <View style={s.brandMark}>
              <SetuIcon name="shield-check" size={18} color={P.white} />
            </View>
            <View>
              <Text style={s.brandTitle}>SETU</Text>
              <Text style={s.brandSub}>{t('असेसर हब', 'Assessor Hub')}</Text>
            </View>
          </View>
          <View style={{ gap: 4, flex: 1 }}>
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[s.sideItem, active && s.sideItemActive]}
                  onPress={() => setTab(item.id)}
                >
                  <SetuIcon name={item.icon} size={17} color={active ? P.white : '#94A3B8'} />
                  <Text style={[s.sideLabel, active && s.sideLabelActive]}>{item.label}</Text>
                  {Boolean(item.badge) && (
                    <View style={[s.navBadge, active && { backgroundColor: P.indigo }]}>
                      <Text style={s.navBadgeText}>{item.badge}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
          {onOpenAiHelper && (
            <TouchableOpacity style={s.sideAiBtn} onPress={() => onOpenAiHelper('')}>
              <SetuIcon name="sparkles" size={15} color="#A5B4FC" />
              <Text style={s.sideAiText}>{t('SETU सहायक', 'SETU Assistant')}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Main Content Area */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[s.content, !isDesktop && { paddingBottom: 88 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadAll(true)} tintColor={P.indigo} />}
      >
        <View style={s.inner}>
          <View style={s.pageHead}>
            <Text style={s.pageTitle}>
              {navItems.find((n) => n.id === tab)?.label}
            </Text>
            <TouchableOpacity style={s.refreshBtn} onPress={() => void loadAll(true)}>
              <SetuIcon name="refresh" size={15} color={P.navy} />
            </TouchableOpacity>
          </View>
          {renderMainContent()}
        </View>
      </ScrollView>

      {/* Mobile Bottom Navigation */}
      {!isDesktop && (
        <View style={s.bottomNav}>
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <TouchableOpacity key={item.id} style={s.bottomItem} onPress={() => setTab(item.id)}>
                <View style={s.bottomIconWrap}>
                  <SetuIcon name={item.icon} size={19} color={active ? P.indigo : P.textMuted} />
                  {Boolean(item.badge) && (
                    <View style={s.bottomBadge}>
                      <Text style={s.bottomBadgeText}>{item.badge}</Text>
                    </View>
                  )}
                </View>
                <Text style={[s.bottomLabel, active && s.bottomLabelActive]} numberOfLines={1}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
};

const s = StyleSheet.create({
  shell: { flex: 1, backgroundColor: P.bg },
  shellDesktop: { flexDirection: 'row' },
  sidebar: {
    width: 232,
    backgroundColor: P.navy,
    padding: 16,
    gap: 20,
    borderRightWidth: 1,
    borderRightColor: P.navySoft,
  },
  brandBox: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  brandMark: { width: 36, height: 36, borderRadius: 10, backgroundColor: P.indigo, alignItems: 'center', justifyContent: 'center' },
  brandTitle: { fontSize: 16, fontWeight: '900', color: P.white, letterSpacing: 0.4 },
  brandSub: { fontSize: 11, fontWeight: '600', color: '#94A3B8' },
  sideItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 10 },
  sideItemActive: { backgroundColor: P.navySoft },
  sideLabel: { flex: 1, fontSize: 13, fontWeight: '700', color: '#94A3B8' },
  sideLabelActive: { color: P.white },
  navBadge: { backgroundColor: '#334155', minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  navBadgeText: { color: P.white, fontSize: 11, fontWeight: '800' },
  sideAiBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: 'rgba(79,70,229,0.22)', borderWidth: 1, borderColor: 'rgba(165,180,252,0.35)', borderRadius: 10, paddingVertical: 10 },
  sideAiText: { color: '#E0E7FF', fontSize: 12, fontWeight: '800' },
  content: { padding: 16 },
  inner: { width: '100%', maxWidth: 1080, alignSelf: 'center', gap: 14 },
  pageHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pageTitle: { fontSize: 20, fontWeight: '900', color: P.navy },
  refreshBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: P.white, borderWidth: 1, borderColor: P.border, alignItems: 'center', justifyContent: 'center' },
  heroCard: { backgroundColor: P.white, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: P.border, gap: 14 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  avatarImg: { width: 52, height: 52, borderRadius: 14, borderWidth: 1, borderColor: P.border },
  avatarBox: { width: 52, height: 52, borderRadius: 14, backgroundColor: P.navy, alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { color: P.white, fontSize: 20, fontWeight: '900' },
  heroName: { fontSize: 17, fontWeight: '900', color: P.navy },
  heroSub: { fontSize: 12, color: P.textMuted, marginTop: 2 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  statusPillText: { fontSize: 11, fontWeight: '800' },
  availBox: { alignItems: 'flex-end', gap: 2 },
  availLabel: { fontSize: 11, fontWeight: '700', color: P.textMuted },
  progressWrap: { backgroundColor: P.bg, borderRadius: 12, padding: 12, gap: 6, borderWidth: 1, borderColor: P.border },
  progressHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressLabel: { fontSize: 12, fontWeight: '700', color: P.navy },
  progressPct: { fontSize: 12, fontWeight: '900', color: P.indigo },
  progressTrack: { height: 7, borderRadius: 999, backgroundColor: P.border, overflow: 'hidden' },
  progressFill: { height: 7, borderRadius: 999, backgroundColor: P.indigo },
  completeLink: { fontSize: 12, fontWeight: '700', color: P.indigo },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { flex: 1, minWidth: 140, backgroundColor: P.white, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: P.border, gap: 4 },
  kpiVal: { fontSize: 20, fontWeight: '900', color: P.navy, marginTop: 2 },
  kpiLabel: { fontSize: 12, fontWeight: '600', color: P.textMuted },
  card: { backgroundColor: P.white, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: P.border, gap: 10 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: P.navy },
  linkText: { fontSize: 12, fontWeight: '800', color: P.indigo },
  rowItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 11, borderRadius: 10, backgroundColor: P.bg, borderWidth: 1, borderColor: P.border },
  rowTitle: { fontSize: 13, fontWeight: '800', color: P.navy },
  rowSub: { fontSize: 12, color: P.textMuted, marginTop: 1 },
  emptyInner: { paddingVertical: 18, alignItems: 'center', gap: 8 },
  emptySub: { fontSize: 12, color: P.textMuted },
  primaryBtn: { backgroundColor: P.indigo, paddingHorizontal: 16, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: P.white, fontSize: 12, fontWeight: '800' },
  loadingBox: { paddingVertical: 20, alignItems: 'center' },
  errBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: P.dangerBg, borderWidth: 1, borderColor: '#FCA5A5', borderRadius: 12, padding: 12 },
  errText: { flex: 1, fontSize: 12, color: P.danger, fontWeight: '700' },
  retryText: { fontSize: 12, color: P.danger, fontWeight: '900' },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: P.white,
    borderTopWidth: 1,
    borderTopColor: P.border,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  bottomItem: { flex: 1, alignItems: 'center', gap: 2 },
  bottomIconWrap: { position: 'relative' },
  bottomBadge: { position: 'absolute', top: -4, right: -9, backgroundColor: P.indigo, minWidth: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  bottomBadgeText: { color: P.white, fontSize: 10, fontWeight: '900' },
  bottomLabel: { fontSize: 11, fontWeight: '600', color: P.textMuted },
  bottomLabelActive: { color: P.indigo, fontWeight: '800' },
});
