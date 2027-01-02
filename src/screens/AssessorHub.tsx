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
  Platform,
} from 'react-native';
import { Contractor, JobPostItem } from '../data/mockData';
import { Language } from '../i18n/translations';
import { ApiService } from '../services/api';
import { SetuIcon, SetuIconName } from '../components/SetuIcon';
import { showAppAlert, showAppToast } from '../utils/appAlert';
import { useTheme } from '../theme/ThemeContext';
import {
  AssessorAssignment,
  AssessorOwnerProfile,
  AssessorPalette,
  AssessorPaymentsData,
  AssessorTabId,
  ProfileSubTab,
  cleanAssessorBio,
  cleanAssessorSkills,
  cleanMaskedId,
  computeProfileCompletion,
  displayAssessorName,
  displayCityLabel,
  cleanNotificationLine,
  evaluateAssessorJobMatch,
  fmtInr,
  formatDegreeLabel,
  getAssessorPalette,
  isAssessorJob,
  isHiLang,
  statusMeta,
  trAssessor,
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
    kycStatus: c.verified ? 'APPROVED' : String((c as any).moderationStatus || '').toUpperCase() === 'SUSPENDED' ? 'REJECTED' : 'PENDING',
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
    savedJobIds: Array.isArray((c as any).savedJobIds) ? (c as any).savedJobIds : [],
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
  const { isDark } = useTheme();
  const P = useMemo(() => getAssessorPalette(isDark), [isDark]);
  const s = useMemo(() => makeStyles(P), [P]);
  const isHi = isHiLang(language);
  const t = useCallback((hi: string, en: string, hg?: string) => trAssessor(language, hi, en, hg), [language]);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 960;

  const [tab, setTab] = useState<AssessorTabId>('DASHBOARD');
  const [profileSubTab, setProfileSubTab] = useState<ProfileSubTab>('OVERVIEW');
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [profile, setProfile] = useState<AssessorOwnerProfile>(() => buildFallbackProfile(contractor));
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [jobs, setJobs] = useState<JobPostItem[]>([]);
  const [assignments, setAssignments] = useState<AssessorAssignment[]>([]);
  const [payments, setPayments] = useState<AssessorPaymentsData | null>(null);
  const [recentNotifs, setRecentNotifs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [togglingAvail, setTogglingAvail] = useState(false);
  const loadInFlightRef = React.useRef(false);

  const loadAll = useCallback(async (isPull = false, silent = false) => {
    if (!ApiService.getAuthToken() || loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    if (isPull) setRefreshing(true);
    else if (!silent) setLoading(true);
    if (!silent) setErrorMsg('');
    try {
      const [profRes, jobsRes, asgRes, payRes, notifRes] = await Promise.all([
        ApiService.getAssessorProfile().catch(() => null),
        ApiService.getJobs({ category: 'all' }).catch(() => null),
        ApiService.getAssessorAssignments().catch(() => null),
        ApiService.getAssessorPayments().catch(() => null),
        ApiService.getNotifications().catch(() => null),
      ]);
      if (profRes?.success && profRes.profile) {
        setProfile(profRes.profile);
        setProfileLoaded(true);
      }
      if (jobsRes?.success && Array.isArray(jobsRes.data)) setJobs(jobsRes.data);
      if (asgRes?.success && Array.isArray(asgRes.data)) setAssignments(asgRes.data);
      if (payRes?.success) setPayments(payRes);
      if (notifRes?.success && Array.isArray(notifRes.notifications)) setRecentNotifs(notifRes.notifications.slice(0, 3));
      if (!profRes?.success && !jobsRes?.success && !asgRes?.success) {
        if (!silent) setErrorMsg(t('डेटा लोड नहीं हो सका। पुनः प्रयास करें।', 'Unable to sync workspace. Please retry.', 'Data sync nahi hua. Retry karein.'));
      } else {
        setLastSyncedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      }
    } finally {
      loadInFlightRef.current = false;
      if (!silent) setLoading(false);
      setRefreshing(false);
    }
  }, [t]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadAll(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [loadAll, contractor.id]);

  // Automatic background synchronization on tab focus / visibility + gentle 60s poll
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadAll(false, true);
    };
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') void loadAll(false, true);
    }, 60000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [loadAll]);

  const handleToggleAvailability = async (val: boolean) => {
    if (!profile.verified && profile.kycStatus === 'REJECTED') {
      showAppAlert(
        t('KYC आवश्यक', 'KYC Required', 'KYC Zaroori'),
        t('अस्वीकृत KYC में आप उपलब्ध नहीं दिख सकते। कृपया पहले पुनः आवेदन करें।', 'You cannot appear available while KYC is rejected. Please re-apply first.', 'KYC reject hai — pehle dobara apply karein.')
      );
      return;
    }
    setTogglingAvail(true);
    const prev = profile.available;
    setProfile((p) => ({ ...p, available: val }));
    try {
      const res = await ApiService.updateAssessorProfile({ available: val });
      if (res?.success && res.profile) {
        setProfile(res.profile);
        onUpdateContractorProfile?.({ available: val });
        showAppToast(
          val ? t('अब उपलब्ध हैं', 'Now available', 'Ab available hain') : t('व्यस्त सेट किया गया', 'Marked busy', 'Busy set kiya'),
          '',
          'info'
        );
      } else {
        setProfile((p) => ({ ...p, available: prev }));
        showAppAlert(t('त्रुटि', 'Error', 'Error'), res?.error || t('उपलब्धता अपडेट नहीं हो सकी।', 'Could not update availability.', 'Update nahi ho saka.'));
      }
    } finally {
      setTogglingAvail(false);
    }
  };

  const completion = useMemo(() => computeProfileCompletion(profile), [profile]);
  const recommendedJobs = useMemo(
    () =>
      jobs
        .filter((j) => isAssessorJob(j))
        .map((j) => ({ job: j as JobPostItem & Record<string, any>, match: evaluateAssessorJobMatch(j as any, profile, isHi) }))
        .filter((x) => x.match.eligible)
        .sort((a, b) => b.match.score - a.match.score),
    [jobs, profile, isHi]
  );
  const upcomingAssignments = useMemo(
    () =>
      assignments
        .filter((a) => ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'REVISION_REQUESTED'].includes(a.status))
        .sort((a, b) => (a.startDate || '9999').localeCompare(b.startDate || '9999')),
    [assignments]
  );
  const activeCount = useMemo(
    () => assignments.filter((a) => ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'REVISION_REQUESTED', 'SUBMITTED', 'UNDER_REVIEW'].includes(a.status)).length,
    [assignments]
  );
  const completedCount = useMemo(
    () => assignments.filter((a) => a.status === 'COMPLETED').length,
    [assignments]
  );
  const pendingDocsCount = useMemo(
    () => (profile.assessorDocuments || []).filter((d) => d.status === 'REJECTED' || d.status === 'EXPIRED').length,
    [profile.assessorDocuments]
  );

  const navItems: { id: AssessorTabId; icon: SetuIconName; label: string; badge?: number }[] = [
    { id: 'DASHBOARD', icon: 'layout-dashboard', label: t('डैशबोर्ड', 'Dashboard', 'Dashboard') },
    { id: 'MARKETPLACE', icon: 'briefcase', label: t('अवसर', 'Jobs', 'Jobs'), badge: recommendedJobs.length || undefined },
    { id: 'ASSIGNMENTS', icon: 'clipboard-list', label: t('असाइनमेंट', 'Assignments', 'Work'), badge: activeCount || undefined },
    { id: 'PAYMENTS', icon: 'wallet', label: t('भुगतान', 'Payments', 'Payout') },
    { id: 'PROFILE', icon: 'user', label: t('प्रोफाइल', 'Profile', 'Profile'), badge: pendingDocsCount || undefined },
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
          language={language}
          isDark={isDark}
          onRefresh={() => loadAll(true)}
          onApplied={handleAssignmentUpdate}
          onSavedChanged={(nextIds) => setProfile((p) => ({ ...p, savedJobIds: nextIds }))}
        />
      );
    }
    if (tab === 'ASSIGNMENTS') {
      return (
        <AssessorAssignmentsTab
          assignments={assignments}
          loading={loading}
          language={language}
          isDark={isDark}
          onUpdated={handleAssignmentUpdate}
        />
      );
    }
    if (tab === 'PAYMENTS') {
      return (
        <AssessorPaymentsTab
          data={payments}
          profile={profile}
          loading={loading}
          language={language}
          isDark={isDark}
          onGoProfile={() => setTab('PROFILE')}
        />
      );
    }
    if (tab === 'PROFILE') {
      return (
        <AssessorProfileTab
          key={profileLoaded ? `loaded_${profile.id}` : `fallback_${profile.id}`}
          profile={profile}
          language={language}
          isDark={isDark}
          initialSubTab={profileSubTab}
          avatarBroken={avatarBroken}
          onAvatarError={() => setAvatarBroken(true)}
          onProfileUpdated={(next) => {
            if (next.avatar !== profile.avatar) setAvatarBroken(false);
            setProfile(next);
            onUpdateContractorProfile?.({
              name: next.name,
              avatar: next.avatar,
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

    return (
      <View style={{ gap: 12 }}>
        {Boolean(errorMsg) && (
          <View style={s.errBanner}>
            <SetuIcon name="alert" size={16} color={P.danger} />
            <Text style={s.errText}>{errorMsg}</Text>
            <TouchableOpacity onPress={() => void loadAll(false)}>
              <Text style={s.retryText}>{t('पुनः प्रयास', 'Retry', 'Retry')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {!profile.verified && profile.kycStatus === 'REJECTED' && (
          <TouchableOpacity
            style={s.errBanner}
            onPress={() => {
              setProfileSubTab('DOCUMENTS');
              setTab('PROFILE');
            }}
          >
            <SetuIcon name="alert" size={16} color={P.danger} />
            <View style={{ flex: 1 }}>
              <Text style={s.errText}>
                {t(
                  'KYC अस्वीकृत — सुधार करके दोबारा आवेदन करें।',
                  'KYC Rejected — update details & reapply.',
                  'KYC Rejected — fix karke dobara apply karein.'
                )}
              </Text>
              {Boolean(profile.kycReviewerNotes) && (
                <Text style={[s.errText, { fontWeight: '600', opacity: 0.9, marginTop: 2 }]} numberOfLines={2}>
                  {t('कारण', 'Reason', 'Reason')}: {profile.kycReviewerNotes}
                </Text>
              )}
            </View>
            <Text style={s.retryText}>{t('पुनः आवेदन →', 'Re-apply →', 'Re-apply →')}</Text>
          </TouchableOpacity>
        )}

        {pendingDocsCount > 0 && (
          <TouchableOpacity style={s.warnBanner} onPress={() => setTab('PROFILE')}>
            <SetuIcon name="alert" size={16} color={P.warning} />
            <Text style={s.warnText}>
              {t(
                `${pendingDocsCount} दस्तावेज़ अस्वीकृत या समाप्त — अपडेट करें।`,
                `${pendingDocsCount} document(s) rejected or expired — tap to update.`,
                `${pendingDocsCount} doc rejected ya expired hai — update karein.`
              )}
            </Text>
          </TouchableOpacity>
        )}

        {/* Compact Profile & Verification Hero */}
        <View style={s.heroCard}>
          <View style={s.heroTop}>
            {profile.avatar && !avatarBroken ? (
              <Image source={{ uri: profile.avatar }} style={s.avatarImg} onError={() => setAvatarBroken(true)} />
            ) : (
              <View style={s.avatarBox}>
                <Text style={s.avatarLetter}>{(displayAssessorName(profile.name) || 'A').charAt(0).toUpperCase()}</Text>
              </View>
            )}
            <View style={{ flex: 1, minWidth: 140 }}>
              <Text style={s.heroName} numberOfLines={1}>{displayAssessorName(profile.name)}</Text>
              <View style={s.metaPillRow}>
                {Boolean(profile.qualification) && (
                  <View style={s.metaChip}>
                    <SetuIcon name="award" size={11} color={P.indigo} />
                    <Text style={s.metaChipText} numberOfLines={1}>{formatDegreeLabel(profile.qualification)}</Text>
                  </View>
                )}
                {Boolean(profile.city) && (
                  <View style={s.metaChip}>
                    <SetuIcon name="map-pin" size={11} color={P.textMuted} />
                    <Text style={s.metaChipText} numberOfLines={1}>{displayCityLabel(profile.city, isHi)}</Text>
                  </View>
                )}
                <View style={s.metaChip}>
                  <SetuIcon name="globe" size={11} color={P.info} />
                  <Text style={s.metaChipText} numberOfLines={1}>{workModeLabel(profile.preferredWorkScope, isHi)}</Text>
                </View>
              </View>
              <View style={s.badgeRow}>
                {(() => {
                  const isRejected = !profile.verified && profile.kycStatus === 'REJECTED';
                  const pillBg = profile.verified ? P.successBg : isRejected ? P.dangerBg : P.warningBg;
                  const pillFg = profile.verified ? P.success : isRejected ? P.danger : P.warning;
                  const pillIcon = profile.verified ? 'shield-check' : isRejected ? 'alert' : 'clock';
                  const pillLabel = profile.verified
                    ? t('सत्यापित', 'Verified', 'Verified')
                    : isRejected
                    ? t('KYC अस्वीकृत', 'KYC Rejected', 'KYC Rejected')
                    : t('सत्यापन लंबित', 'Pending Review', 'Pending');
                  return (
                    <View style={[s.statusPill, { backgroundColor: pillBg }]}>
                      <SetuIcon name={pillIcon} size={12} color={pillFg} />
                      <Text style={[s.statusPillText, { color: pillFg }]}>{pillLabel}</Text>
                    </View>
                  );
                })()}
              </View>
            </View>
            <View style={s.availBox}>
              {(() => {
                const blocked = !profile.verified && profile.kycStatus === 'REJECTED';
                return (
                  <>
                    <Text style={s.availLabel}>
                      {blocked ? t('रुका हुआ', 'Paused', 'Paused') : profile.available ? t('उपलब्ध', 'Available', 'Available') : t('व्यस्त', 'Busy', 'Busy')}
                    </Text>
                    <Switch
                      value={!blocked && profile.available}
                      disabled={togglingAvail || blocked}
                      onValueChange={(v) => void handleToggleAvailability(v)}
                      trackColor={{ false: '#64748B', true: '#6366F1' }}
                      thumbColor={!blocked && profile.available ? '#FFFFFF' : '#CBD5E1'}
                    />
                  </>
                );
              })()}
            </View>
          </View>

          <View style={s.progressWrap}>
            <View style={s.progressHead}>
              <Text style={s.progressLabel}>{t('प्रोफाइल पूर्णता', 'Profile Completion', 'Profile Completion')}</Text>
              <Text style={s.progressPct}>{completion.percent}%</Text>
            </View>
            <View style={s.progressTrack}>
              <View style={[s.progressFill, { width: `${completion.percent}%` as any }]} />
            </View>
            {completion.items.filter((i) => !i.ok).length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                {completion.items
                  .filter((i) => !i.ok)
                  .slice(0, 4)
                  .map((item) => (
                    <TouchableOpacity
                      key={item.id}
                      style={s.todoPill}
                      onPress={() => {
                        setProfileSubTab(item.section);
                        setTab('PROFILE');
                      }}
                    >
                      <Text style={s.todoPillText}>+ {trAssessor(language, item.labelHi, item.label, item.labelHg)}</Text>
                    </TouchableOpacity>
                  ))}
              </View>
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
              <SetuIcon name="briefcase" size={17} color={P.indigo} />
              <Text style={s.kpiVal}>{recommendedJobs.length}</Text>
              <Text style={s.kpiLabel}>{t('मेल अवसर', 'Matched Jobs', 'Matched Jobs')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.kpiCard} onPress={() => setTab('ASSIGNMENTS')}>
              <SetuIcon name="clipboard-list" size={17} color={P.info} />
              <Text style={s.kpiVal}>{activeCount}</Text>
              <Text style={s.kpiLabel}>{t('सक्रिय', 'Active', 'Active')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.kpiCard} onPress={() => setTab('ASSIGNMENTS')}>
              <SetuIcon name="check-circle" size={17} color={P.success} />
              <Text style={s.kpiVal}>{completedCount}</Text>
              <Text style={s.kpiLabel}>{t('पूर्ण', 'Completed', 'Completed')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.kpiCard} onPress={() => setTab('PAYMENTS')}>
              <SetuIcon name="trending-up" size={17} color={P.success} />
              <Text style={s.kpiVal}>{fmtInr(payments?.summary.totalEarned || 0)}</Text>
              <Text style={s.kpiLabel}>{t('सत्यापित आय', 'Earnings', 'Earnings')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.kpiCard} onPress={() => setTab('PAYMENTS')}>
              <SetuIcon name="clock" size={17} color={P.warning} />
              <Text style={s.kpiVal}>{fmtInr(payments?.summary.pendingSettlement || 0)}</Text>
              <Text style={s.kpiLabel}>{t('लंबित', 'Pending Pay', 'Pending Pay')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Recommended Jobs */}
        <View style={s.card}>
          <View style={s.cardHead}>
            <Text style={s.cardTitle}>{t('अनुशंसित अवसर', 'Recommended Jobs', 'Recommended Jobs')}</Text>
            <TouchableOpacity onPress={() => setTab('MARKETPLACE')}>
              <Text style={s.linkText}>{t('सभी देखें', 'View all', 'Sab dekhein')}</Text>
            </TouchableOpacity>
          </View>
          {recommendedJobs.length === 0 ? (
            <Text style={s.emptySub}>{t('नए स्वीकृत ऑडिट अवसर आते ही यहाँ दिखेंगे।', 'Eligible audit assignments appear here automatically.', 'Eligible jobs aate hi yahan dikhenge.')}</Text>
          ) : (
            recommendedJobs.slice(0, 3).map(({ job, match }) => (
              <TouchableOpacity key={job.id} style={s.rowItem} onPress={() => setTab('MARKETPLACE')}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.rowTitle} numberOfLines={1}>{job.title}</Text>
                  <Text style={s.rowSub} numberOfLines={1}>
                    {[job.city || 'India', Number(job.assessmentFee ?? job.budget) > 0 ? fmtInr(Number(job.assessmentFee ?? job.budget)) : ''].filter(Boolean).join(' • ')}
                  </Text>
                </View>
                <View style={[s.statusPill, { backgroundColor: P.successBg }]}>
                  <Text style={[s.statusPillText, { color: P.success }]}>{match.score}%</Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>

        {/* Upcoming Assignments */}
        <View style={s.card}>
          <View style={s.cardHead}>
            <Text style={s.cardTitle}>{t('आगामी असाइनमेंट', 'Upcoming Assignments', 'Upcoming Work')}</Text>
            <TouchableOpacity onPress={() => setTab('ASSIGNMENTS')}>
              <Text style={s.linkText}>{t('सभी देखें', 'View all', 'Sab dekhein')}</Text>
            </TouchableOpacity>
          </View>
          {upcomingAssignments.length === 0 ? (
            <View style={s.emptyInner}>
              <SetuIcon name="calendar" size={22} color={P.textMuted} />
              <Text style={s.emptySub}>{t('कोई सक्रिय असाइनमेंट नहीं है।', 'No active assignments scheduled.', 'Koi active assignment nahi hai.')}</Text>
            </View>
          ) : (
            upcomingAssignments.slice(0, 3).map((a) => {
              const meta = statusMeta(a.status, isHi);
              return (
                <TouchableOpacity key={a.id} style={s.rowItem} onPress={() => setTab('ASSIGNMENTS')}>
                  <View style={{ flex: 1, minWidth: 0 }}>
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

        {/* Recent Notifications */}
        {recentNotifs.length > 0 && (
          <View style={s.card}>
            <Text style={s.cardTitle}>{t('सूचनाएँ', 'Notifications', 'Notifications')}</Text>
            {recentNotifs.map((n, i) => (
              <View key={n.id || i} style={s.notifRow}>
                <SetuIcon name="bell" size={14} color={P.indigo} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.rowTitle} numberOfLines={1}>{cleanNotificationLine(n.title)}</Text>
                  {Boolean(n.message) && <Text style={s.rowSub} numberOfLines={1}>{cleanNotificationLine(n.message)}</Text>}
                </View>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={[s.shell, isDesktop && s.shellDesktop]}>
      {isDesktop && (
        <View style={s.sidebar}>
          <View style={s.brandBox}>
            <View style={s.brandMark}>
              <SetuIcon name="shield-check" size={18} color="#FFFFFF" />
            </View>
            <View>
              <Text style={s.brandTitle}>SETU</Text>
              <Text style={s.brandSub}>{t('असेसर हब', 'Assessor Hub', 'Assessor Hub')}</Text>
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
                  <SetuIcon name={item.icon} size={17} color={active ? (P.isDark ? '#FFFFFF' : '#4F46E5') : P.textMuted} />
                  <Text style={[s.sideLabel, active && s.sideLabelActive]}>{item.label}</Text>
                  {Boolean(item.badge) && (
                    <View style={[s.navBadge, active && { backgroundColor: '#4F46E5' }]}>
                      <Text style={s.navBadgeText}>{item.badge}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
          {onOpenAiHelper && (
            <TouchableOpacity style={s.sideAiBtn} onPress={() => onOpenAiHelper('')}>
              <SetuIcon name="sparkles" size={15} color={P.isDark ? '#A5B4FC' : '#4F46E5'} />
              <Text style={s.sideAiText}>{t('SETU सहायक', 'SETU Assistant', 'SETU AI')}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      <ScrollView
        style={[{ flex: 1 }, isDesktop && Platform.OS === 'web' && ({ marginLeft: 232 } as any)]}
        contentContainerStyle={[s.content, !isDesktop && { paddingBottom: 84 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadAll(true)} tintColor={P.indigo} />}
      >
        <View style={s.inner}>
          <View style={s.pageHead}>
            <Text style={s.pageTitle}>{navItems.find((n) => n.id === tab)?.label}</Text>
            {Boolean(lastSyncedAt) && (
              <Text style={s.syncText}>{t('सिंक', 'Synced', 'Synced')} {lastSyncedAt}</Text>
            )}
          </View>
          {renderMainContent()}
        </View>
      </ScrollView>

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

function makeStyles(P: AssessorPalette) {
  return StyleSheet.create({
    shell: { flex: 1, width: '100%', backgroundColor: P.bg },
    shellDesktop: { flexDirection: 'row', width: '100%' },
    sidebar: {
      width: 232,
      backgroundColor: P.isDark ? '#0F172A' : '#FFFFFF',
      padding: 16,
      gap: 18,
      borderRightWidth: 1,
      borderRightColor: P.border,
      ...(Platform.OS === 'web'
        ? ({
            position: 'fixed',
            top: 54,
            left: 0,
            bottom: 0,
            zIndex: 30,
            overflowY: 'auto',
          } as any)
        : {}),
    },
    brandBox: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
    brandMark: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#4F46E5', alignItems: 'center', justifyContent: 'center' },
    brandTitle: { fontSize: 16, fontWeight: '900', color: P.navy, letterSpacing: 0.4 },
    brandSub: { fontSize: 11, fontWeight: '600', color: P.textMuted },
    sideItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 10 },
    sideItemActive: { backgroundColor: P.isDark ? '#1E293B' : '#EEF2FF' },
    sideLabel: { flex: 1, fontSize: 13, fontWeight: '700', color: P.textMuted },
    sideLabelActive: { color: P.isDark ? '#FFFFFF' : '#4F46E5' },
    navBadge: { backgroundColor: P.isDark ? '#334155' : '#CBD5E1', minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
    navBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
    sideAiBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: P.indigoSoft, borderWidth: 1, borderColor: P.indigoBorder, borderRadius: 10, paddingVertical: 11 },
    sideAiText: { color: P.indigo, fontSize: 12, fontWeight: '800' },
    content: { padding: 14 },
    inner: { width: '100%', maxWidth: 1080, alignSelf: 'center', gap: 12 },
    pageHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    pageTitle: { fontSize: 19, fontWeight: '900', color: P.navy },
    syncText: { fontSize: 11, fontWeight: '700', color: P.textMuted },
    heroCard: { backgroundColor: P.white, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: P.border, gap: 12 },
    heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
    avatarImg: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: P.border },
    avatarBox: { width: 48, height: 48, borderRadius: 12, backgroundColor: P.isDark ? '#334155' : '#EEF2FF', borderWidth: P.isDark ? 0 : 1, borderColor: P.indigoBorder, alignItems: 'center', justifyContent: 'center' },
    avatarLetter: { color: P.isDark ? '#FFFFFF' : '#4F46E5', fontSize: 18, fontWeight: '900' },
    heroName: { fontSize: 16, fontWeight: '900', color: P.navy },
    heroSub: { fontSize: 12, color: P.textMuted, marginTop: 2 },
    metaPillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 5 },
    metaChip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: P.bg, borderWidth: 1, borderColor: P.border, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, maxWidth: '100%' },
    metaChipText: { fontSize: 11, fontWeight: '700', color: P.text },
    todoPill: { backgroundColor: P.indigoSoft, borderWidth: 1, borderColor: P.indigoBorder, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
    todoPillText: { fontSize: 11, fontWeight: '800', color: P.indigo },
    badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 5 },
    statusPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
    statusPillText: { fontSize: 11, fontWeight: '800' },
    availBox: { alignItems: 'flex-end', gap: 2 },
    availLabel: { fontSize: 11, fontWeight: '700', color: P.textMuted },
    progressWrap: { backgroundColor: P.bg, borderRadius: 12, padding: 10, gap: 5, borderWidth: 1, borderColor: P.border },
    progressHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    progressLabel: { fontSize: 12, fontWeight: '700', color: P.navy },
    progressPct: { fontSize: 12, fontWeight: '900', color: P.indigo },
    progressTrack: { height: 6, borderRadius: 999, backgroundColor: P.border, overflow: 'hidden' },
    progressFill: { height: 6, borderRadius: 999, backgroundColor: P.indigo },
    completeLink: { fontSize: 12, fontWeight: '700', color: P.indigo },
    kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    kpiCard: { flex: 1, minWidth: 110, backgroundColor: P.white, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: P.border, gap: 3 },
    kpiVal: { fontSize: 18, fontWeight: '900', color: P.navy, marginTop: 2 },
    kpiLabel: { fontSize: 11, fontWeight: '600', color: P.textMuted },
    card: { backgroundColor: P.white, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: P.border, gap: 8 },
    cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    cardTitle: { fontSize: 14, fontWeight: '800', color: P.navy },
    linkText: { fontSize: 12, fontWeight: '800', color: P.indigo },
    rowItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 10, borderRadius: 10, backgroundColor: P.bg, borderWidth: 1, borderColor: P.border },
    notifRow: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 9, borderRadius: 10, backgroundColor: P.bg, borderWidth: 1, borderColor: P.border },
    rowTitle: { fontSize: 13, fontWeight: '800', color: P.navy },
    rowSub: { fontSize: 12, color: P.textMuted, marginTop: 1 },
    emptyInner: { paddingVertical: 14, alignItems: 'center', gap: 6 },
    emptySub: { fontSize: 12, color: P.textMuted },
    loadingBox: { paddingVertical: 20, alignItems: 'center' },
    errBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: P.dangerBg, borderWidth: 1, borderColor: P.danger, borderRadius: 12, padding: 11 },
    errText: { flex: 1, fontSize: 12, color: P.danger, fontWeight: '700' },
    retryText: { fontSize: 12, color: P.danger, fontWeight: '900' },
    warnBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: P.warningBg, borderWidth: 1, borderColor: P.warning, borderRadius: 12, padding: 11 },
    warnText: { flex: 1, fontSize: 12, color: P.warning, fontWeight: '700' },
    bottomNav: {
      flexDirection: 'row',
      backgroundColor: P.white,
      borderTopWidth: 1,
      borderTopColor: P.border,
      paddingVertical: 9,
      paddingHorizontal: 4,
      ...(Platform.OS === 'web'
        ? ({
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 45,
          } as any)
        : {}),
    },
    bottomItem: { flex: 1, alignItems: 'center', gap: 2 },
    bottomIconWrap: { position: 'relative' },
    bottomBadge: { position: 'absolute', top: -4, right: -9, backgroundColor: '#4F46E5', minWidth: 15, height: 15, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
    bottomBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900' },
    bottomLabel: { fontSize: 10, fontWeight: '600', color: P.textMuted },
    bottomLabelActive: { color: P.indigo, fontWeight: '800' },
  });
}
