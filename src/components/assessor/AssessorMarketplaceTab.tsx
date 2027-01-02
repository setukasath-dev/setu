import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { JobPostItem } from '../../data/mockData';
import { Language } from '../../i18n/translations';
import { SetuIcon } from '../SetuIcon';
import { ApiService } from '../../services/api';
import { showAppAlert, showAppToast } from '../../utils/appAlert';
import {
  ASSESSOR_SECTORS,
  ASSIGNMENT_TYPES,
  AssessorAssignment,
  AssessorOwnerProfile,
  AssessorPalette,
  checkDateOverlap,
  evaluateAssessorJobMatch,
  fmtInr,
  getAssessorPalette,
  isAssessorJob,
  isHiLang,
  trAssessor,
  workModeLabel,
} from './assessorTypes';

interface AssessorMarketplaceTabProps {
  profile: AssessorOwnerProfile;
  jobs: JobPostItem[];
  assignments: AssessorAssignment[];
  loading: boolean;
  language: Language;
  isDark: boolean;
  onRefresh: () => Promise<void>;
  onApplied: (assignment: AssessorAssignment) => void;
  onSavedChanged: (savedIds: string[]) => void;
}

export const AssessorMarketplaceTab: React.FC<AssessorMarketplaceTabProps> = ({
  profile,
  jobs,
  assignments,
  loading,
  language,
  isDark,
  onRefresh,
  onApplied,
  onSavedChanged,
}) => {
  const P = useMemo(() => getAssessorPalette(isDark), [isDark]);
  const s = useMemo(() => makeStyles(P), [P]);
  const isHi = isHiLang(language);
  const t = (hi: string, en: string, hg?: string) => trAssessor(language, hi, en, hg);

  const [search, setSearch] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [sectorFilter, setSectorFilter] = useState('ALL');
  const [qualFilter, setQualFilter] = useState('');
  const [maxExpFilter, setMaxExpFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [workModeFilter, setWorkModeFilter] = useState('ALL');
  const [dateFromFilter, setDateFromFilter] = useState('');
  const [minFeeFilter, setMinFeeFilter] = useState('');
  const [scopeTab, setScopeTab] = useState<'ELIGIBLE' | 'ALL' | 'SAVED'>('ELIGIBLE');
  const [showFilters, setShowFilters] = useState(false);

  const [applyingJobId, setApplyingJobId] = useState<string | null>(null);
  const [applyNote, setApplyNote] = useState('');
  const [proposedFee, setProposedFee] = useState('');
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [savingJobId, setSavingJobId] = useState<string | null>(null);
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);

  const savedSet = useMemo(() => new Set(profile.savedJobIds || []), [profile.savedJobIds]);

  const assessorJobs = useMemo(
    () =>
      jobs
        .filter((j) => isAssessorJob(j))
        .map((j) => {
          const ext = j as JobPostItem & Record<string, any>;
          const match = evaluateAssessorJobMatch(ext, profile, isHi);
          const existing = assignments.find((a) => a.jobId === j.id && a.status !== 'CANCELLED');
          const conflict = assignments.find(
            (a) =>
              ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'SUBMITTED', 'UNDER_REVIEW', 'REVISION_REQUESTED'].includes(a.status) &&
              checkDateOverlap(ext.startDate, ext.endDate, a.startDate, a.endDate)
          );
          return { job: ext, match, existing, conflict, isSaved: savedSet.has(j.id) };
        }),
    [jobs, profile, assignments, isHi, savedSet]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const loc = locationFilter.trim().toLowerCase();
    const qual = qualFilter.trim().toLowerCase();
    const maxExp = maxExpFilter.trim() ? Number(maxExpFilter) : null;
    const minFee = minFeeFilter.trim() ? Number(minFeeFilter) : null;

    return assessorJobs
      .filter(({ job, match, isSaved }) => {
        if (scopeTab === 'ELIGIBLE' && !match.eligible) return false;
        if (scopeTab === 'SAVED' && !isSaved) return false;
        if (q && !`${job.title} ${job.description} ${job.posterCompany || ''} ${job.sector || ''}`.toLowerCase().includes(q)) return false;
        if (loc && !`${job.city || ''} ${job.locality || ''} ${job.state || ''}`.toLowerCase().includes(loc)) return false;
        if (sectorFilter !== 'ALL' && String(job.sector || '').toLowerCase() !== sectorFilter.toLowerCase()) return false;
        if (qual && !String(job.qualificationRequired || '').toLowerCase().includes(qual)) return false;
        if (maxExp !== null && Number.isFinite(maxExp) && (Number(job.minExperienceYears) || 0) > maxExp) return false;
        if (typeFilter !== 'ALL' && String(job.assignmentType || '').toUpperCase() !== typeFilter) return false;
        if (workModeFilter !== 'ALL' && String(job.workMode || 'DISTRICT').toUpperCase() !== workModeFilter) return false;
        if (dateFromFilter.trim() && /^\d{4}-\d{2}-\d{2}$/.test(dateFromFilter.trim()) && job.startDate && job.startDate < dateFromFilter.trim()) return false;
        const feeVal = Number(job.assessmentFee ?? job.budget) || 0;
        if (minFee !== null && Number.isFinite(minFee) && feeVal < minFee) return false;
        return true;
      })
      .sort((a, b) => b.match.score - a.match.score);
  }, [assessorJobs, scopeTab, search, locationFilter, sectorFilter, qualFilter, maxExpFilter, typeFilter, workModeFilter, dateFromFilter, minFeeFilter]);

  const handleToggleSaved = async (jobId: string) => {
    setSavingJobId(jobId);
    try {
      const res = await ApiService.toggleAssessorSavedJob(jobId);
      if (res?.success && Array.isArray(res.savedJobIds)) {
        onSavedChanged(res.savedJobIds);
        showAppToast(res.saved ? t('सहेजा गया', 'Saved', 'Saved') : t('हटाया गया', 'Removed', 'Removed'), '', 'info');
      } else {
        showAppAlert(t('त्रुटि', 'Error', 'Error'), res?.error || 'Could not update saved jobs.');
      }
    } finally {
      setSavingJobId(null);
    }
  };

  const handleApply = async (jobId: string) => {
    setSubmittingId(jobId);
    try {
      const feeNum = proposedFee.trim() ? Number(proposedFee) : null;
      if (feeNum !== null && (!Number.isFinite(feeNum) || feeNum <= 0)) {
        showAppAlert(t('अमान्य शुल्क', 'Invalid fee', 'Invalid fee'), t('सही शुल्क राशि दर्ज करें।', 'Enter a valid fee amount.', 'Valid fee daalein.'));
        return;
      }
      const res = await ApiService.applyAssessorAssignment({
        jobId,
        applicationNote: applyNote.trim(),
        proposedFee: feeNum,
      });
      if (res?.success && res.assignment) {
        onApplied(res.assignment);
        setApplyingJobId(null);
        setApplyNote('');
        setProposedFee('');
        showAppToast(t('आवेदन जमा हुआ', 'Application submitted', 'Applied!'), '', 'success');
      } else {
        showAppAlert(t('आवेदन असफल', 'Could not apply', 'Apply fail'), res?.error || t('पुनः प्रयास करें।', 'Please try again.', 'Retry karein.'));
      }
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={s.card}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <View style={s.searchBox}>
            <SetuIcon name="search" size={16} color={P.textMuted} />
            <TextInput
              style={s.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder={t('ऑडिट या असाइनमेंट खोजें', 'Search audits or assignments', 'Search audits')}
              placeholderTextColor={P.textMuted}
            />
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('फ़िल्टर', 'Toggle filters', 'Filters')} style={[s.iconBtn, showFilters && s.iconBtnActive]} onPress={() => setShowFilters((p) => !p)}>
            <SetuIcon name="sliders" size={16} color={showFilters ? '#FFFFFF' : P.navy} />
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('रिफ्रेश', 'Refresh jobs', 'Refresh')} style={s.iconBtn} onPress={() => void onRefresh()}>
            <SetuIcon name="refresh" size={16} color={P.navy} />
          </TouchableOpacity>
        </View>

        <View style={{ gap: 6 }}>
          <View style={s.chipWrap}>
            <TouchableOpacity style={[s.chip, scopeTab === 'ELIGIBLE' && s.chipActive]} onPress={() => setScopeTab('ELIGIBLE')}>
              <Text style={[s.chipText, scopeTab === 'ELIGIBLE' && s.chipTextActive]}>{t('पात्र', 'Eligible', 'Eligible')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.chip, scopeTab === 'ALL' && s.chipActive]} onPress={() => setScopeTab('ALL')}>
              <Text style={[s.chipText, scopeTab === 'ALL' && s.chipTextActive]}>{t('सभी', 'All', 'All')} ({assessorJobs.length})</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.chip, scopeTab === 'SAVED' && s.chipActive]} onPress={() => setScopeTab('SAVED')}>
              <Text style={[s.chipText, scopeTab === 'SAVED' && s.chipTextActive]}>
                {t('सहेजे गए', 'Saved', 'Saved')} ({savedSet.size})
              </Text>
            </TouchableOpacity>
          </View>
          <View style={[s.chipWrap, { paddingTop: 6, borderTopWidth: 1, borderTopColor: P.border }]}>
            {(['ALL', 'DISTRICT', 'STATE', 'PAN_INDIA', 'REMOTE'] as const).map((wm) => (
              <TouchableOpacity key={wm} style={[s.chip, workModeFilter === wm && s.chipMode]} onPress={() => setWorkModeFilter(wm)}>
                <Text style={[s.chipText, workModeFilter === wm && s.chipModeText]}>
                  {wm === 'ALL' ? t('सभी मोड', 'All Modes', 'All Modes') : workModeLabel(wm, isHi)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {showFilters && (
          <View style={s.filterGrid}>
            <View style={s.row2}>
              <TextInput style={[s.input, { flex: 1, minWidth: 120 }]} value={locationFilter} onChangeText={setLocationFilter} placeholder={t('स्थान', 'City or state', 'City / state')} placeholderTextColor={P.textMuted} />
              <TextInput style={[s.input, { flex: 1, minWidth: 120 }]} value={qualFilter} onChangeText={setQualFilter} placeholder={t('योग्यता', 'Qualification', 'Qualification')} placeholderTextColor={P.textMuted} />
            </View>
            <View style={s.row2}>
              <View style={{ flex: 1, minWidth: 95, gap: 3 }}>
                <Text style={s.filterLabel}>{t('अधिकतम अनुभव', 'Max req. exp (yrs)', 'Max exp')}</Text>
                <TextInput style={s.input} value={maxExpFilter} onChangeText={(v) => setMaxExpFilter(v.replace(/\D/g, ''))} keyboardType="numeric" placeholder="e.g. 5" placeholderTextColor={P.textMuted} />
              </View>
              <View style={{ flex: 1, minWidth: 95, gap: 3 }}>
                <Text style={s.filterLabel}>{t('न्यूनतम शुल्क ₹', 'Min fee ₹', 'Min ₹')}</Text>
                <TextInput style={s.input} value={minFeeFilter} onChangeText={(v) => setMinFeeFilter(v.replace(/\D/g, ''))} keyboardType="numeric" placeholder="e.g. 1000" placeholderTextColor={P.textMuted} />
              </View>
              <View style={{ flex: 1, minWidth: 118, gap: 3 }}>
                <Text style={s.filterLabel}>{t('प्रारंभ तिथि से', 'Starts after', 'Start date')}</Text>
                <TextInput style={s.input} value={dateFromFilter} onChangeText={setDateFromFilter} placeholder="YYYY-MM-DD" placeholderTextColor={P.textMuted} />
              </View>
            </View>
            <Text style={s.filterLabel}>{t('सेक्टर', 'Sector', 'Sector')}</Text>
            <View style={s.chipWrap}>
              <TouchableOpacity style={[s.chip, sectorFilter === 'ALL' && s.chipActive]} onPress={() => setSectorFilter('ALL')}>
                <Text style={[s.chipText, sectorFilter === 'ALL' && s.chipTextActive]}>{t('सभी', 'All', 'All')}</Text>
              </TouchableOpacity>
              {ASSESSOR_SECTORS.map((sec) => (
                <TouchableOpacity key={sec} style={[s.chip, sectorFilter === sec && s.chipActive]} onPress={() => setSectorFilter(sec)}>
                  <Text style={[s.chipText, sectorFilter === sec && s.chipTextActive]}>{sec}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={s.filterLabel}>{t('प्रकार', 'Assignment Type', 'Type')}</Text>
            <View style={s.chipWrap}>
              <TouchableOpacity style={[s.chip, typeFilter === 'ALL' && s.chipActive]} onPress={() => setTypeFilter('ALL')}>
                <Text style={[s.chipText, typeFilter === 'ALL' && s.chipTextActive]}>{t('सभी', 'All', 'All')}</Text>
              </TouchableOpacity>
              {ASSIGNMENT_TYPES.map((tp) => (
                <TouchableOpacity key={tp.id} style={[s.chip, typeFilter === tp.id && s.chipActive]} onPress={() => setTypeFilter(tp.id)}>
                  <Text style={[s.chipText, typeFilter === tp.id && s.chipTextActive]}>{isHi ? tp.hi : tp.en}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}
      </View>

      {loading ? (
        <View style={s.emptyCard}>
          <ActivityIndicator color={P.indigo} size="large" />
          <Text style={s.emptySub}>{t('अवसर लोड हो रहे हैं...', 'Loading assignments...', 'Jobs load ho rahe hain...')}</Text>
        </View>
      ) : filtered.length === 0 ? (
        <View style={s.emptyCard}>
          <SetuIcon name="briefcase" size={28} color={P.textMuted} />
          <Text style={s.emptyTitle}>{t('कोई मेल खाने वाला अवसर नहीं', 'No matching assignments', 'Koi matching job nahi')}</Text>
          <Text style={s.emptySub}>
            {scopeTab === 'SAVED'
              ? t('अभी कोई अवसर सहेजा नहीं गया है।', 'Bookmark assignments to review them here later.', 'Abhi koi job saved nahi hai.')
              : t('फ़िल्टर बदलकर पुनः देखें। नए अवसर स्वतः दिखेंगे।', 'Adjust filters to broaden results. New approved audits appear automatically.', 'Filters badal kar dekhein.')}
          </Text>
          {(scopeTab !== 'ALL' || workModeFilter !== 'ALL' || search.trim() || locationFilter.trim() || qualFilter.trim() || sectorFilter !== 'ALL' || typeFilter !== 'ALL' || maxExpFilter || minFeeFilter || dateFromFilter) && (
            <TouchableOpacity
              style={s.secondaryBtn}
              onPress={() => {
                setScopeTab('ALL');
                setWorkModeFilter('ALL');
                setSearch('');
                setLocationFilter('');
                setQualFilter('');
                setSectorFilter('ALL');
                setTypeFilter('ALL');
                setMaxExpFilter('');
                setMinFeeFilter('');
                setDateFromFilter('');
              }}
            >
              <Text style={s.secondaryBtnText}>{t('सभी फ़िल्टर हटाएँ', 'Reset filters', 'Reset filters')}</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        filtered.map(({ job, match, existing, conflict, isSaved }) => {
          const fee = Number(job.assessmentFee ?? job.budget) || 0;
          const isOpenApply = applyingJobId === job.id;
          const isExpanded = expandedJobId === job.id;
          return (
            <View key={job.id} style={s.card}>
              <View style={s.jobTop}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.jobTitle}>{job.title}</Text>
                  <Text style={s.jobMeta}>
                    {[job.posterCompany || job.customerName, job.sector || t('ऑडिट', 'Audit', 'Audit'), workModeLabel(job.workMode || 'DISTRICT', isHi)].filter(Boolean).join(' • ')}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={[s.matchBadge, { backgroundColor: match.eligible ? P.successBg : P.warningBg }]}>
                    <Text style={[s.matchText, { color: match.eligible ? P.success : P.warning }]}>{match.score}% {t('मेल', 'Match', 'Match')}</Text>
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={isSaved ? t('सहेजे से हटाएँ', 'Remove bookmark', 'Unsave') : t('सहेजें', 'Bookmark job', 'Save')}
                    style={[s.saveBtn, isSaved && { backgroundColor: P.indigoSoft, borderColor: P.indigoBorder }]}
                    disabled={savingJobId === job.id}
                    onPress={() => void handleToggleSaved(job.id)}
                  >
                    <SetuIcon name={isSaved ? 'bookmark-check' : 'bookmark'} size={15} color={isSaved ? P.indigo : P.textMuted} />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={s.disclosureGrid}>
                <View style={s.discItem}>
                  <Text style={s.discLabel}>{t('असेसमेंट शुल्क', 'Assessment Fee', 'Fee')}</Text>
                  <Text style={s.discVal}>{fee > 0 ? fmtInr(fee) : (job.rateDisplay || t('परामर्श अनुसार', 'Quote based', 'Quote based'))}</Text>
                </View>
                <View style={s.discItem}>
                  <Text style={s.discLabel}>{t('स्थान', 'Location', 'Location')}</Text>
                  <Text style={s.discVal}>{[job.locality, job.city, job.state].filter(Boolean).join(', ') || t('भारत', 'India', 'India')}</Text>
                </View>
                <View style={s.discItem}>
                  <Text style={s.discLabel}>{job.startDate ? t('तिथियाँ', 'Dates', 'Dates') : t('अवधि', 'Duration', 'Duration')}</Text>
                  <Text style={s.discVal}>{job.startDate ? `${job.startDate}${job.endDate ? ` - ${job.endDate}` : ''}` : (job.durationDays ? `${job.durationDays} ${t('दिन', 'days', 'din')}` : t('लचीला', 'Flexible', 'Flexible'))}</Text>
                </View>
                <View style={s.discItem}>
                  <Text style={s.discLabel}>{t('TA/DA', 'TA/DA Policy', 'TA/DA')}</Text>
                  <Text style={s.discVal}>{job.taDaPolicy || t('मानक नीति', 'Standard policy', 'Standard policy')}</Text>
                </View>
              </View>

              {isExpanded && (
                <View style={s.detailsBox}>
                  <Text style={s.scopeText}>{job.assignmentScope || job.description}</Text>
                  <Text style={s.detailLine}>{t('यात्रा / आवास', 'Travel / Stay', 'Travel / Stay')}: {job.travelRequired ? t('आवश्यक', 'Required', 'Required') : t('स्थानीय', 'Local', 'Local')} • {job.accommodationProvided ? t('आवास सहित', 'Provided', 'Included') : t('स्वयं', 'Self', 'Self')}</Text>
                  <Text style={s.detailLine}>{t('भुगतान शर्तें', 'Payment Terms', 'Payment Terms')}: {job.paymentTerms || t('सत्यापन उपरांत', 'Post verification', 'Post verification')}</Text>
                  {Boolean(job.deadline || job.expiresAt) && <Text style={s.detailLine}>{t('अंतिम तिथि', 'Deadline', 'Deadline')}: {job.deadline || String(job.expiresAt).slice(0, 10)}</Text>}
                </View>
              )}

              <TouchableOpacity onPress={() => setExpandedJobId(isExpanded ? null : job.id)}>
                <Text style={s.detailsToggle}>{isExpanded ? t('विवरण छिपाएँ ▲', 'Hide details ▲', 'Hide details ▲') : t('पूरा विवरण देखें ▼', 'View full details ▼', 'Full details ▼')}</Text>
              </TouchableOpacity>

              <View style={s.reasonsBox}>
                {match.reasons.map((r, i) => (
                  <View key={i} style={s.reasonRow}>
                    <SetuIcon name="check-circle" size={13} color={P.success} />
                    <Text style={[s.reasonText, { color: P.success }]}>{r}</Text>
                  </View>
                ))}
                {match.gaps.map((g, i) => (
                  <View key={i} style={s.reasonRow}>
                    <SetuIcon name="alert" size={13} color={P.warning} />
                    <Text style={[s.reasonText, { color: P.warning }]}>{g}</Text>
                  </View>
                ))}
              </View>

              {conflict && (
                <View style={s.conflictBox}>
                  <SetuIcon name="calendar" size={14} color={P.danger} />
                  <Text style={s.conflictText}>{t(`तिथि टकराव: ${conflict.jobTitle}`, `Schedule conflict with ${conflict.jobTitle}`, `Conflict: ${conflict.jobTitle}`)}</Text>
                </View>
              )}

              {existing ? (
                <View style={s.appliedRow}>
                  <SetuIcon name="check-circle" size={16} color={P.indigo} />
                  <Text style={s.appliedText}>
                    {existing.status === 'APPLIED' ? t('आवेदित', 'Applied', 'Applied') : existing.status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                  </Text>
                </View>
              ) : isOpenApply ? (
                <View style={s.applyForm}>
                  <TextInput style={[s.input, s.textarea]} multiline value={applyNote} onChangeText={setApplyNote} placeholder={t('प्रासंगिक अनुभव लिखें', 'Relevant audit experience and availability', 'Experience & availability')} placeholderTextColor={P.textMuted} />
                  <TextInput style={s.input} keyboardType="numeric" value={proposedFee} onChangeText={(v) => setProposedFee(v.replace(/\D/g, ''))} placeholder={t('प्रस्तावित शुल्क (वैकल्पिक)', 'Proposed fee ₹ (optional)', 'Proposed fee ₹')} placeholderTextColor={P.textMuted} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity style={s.secondaryBtn} onPress={() => setApplyingJobId(null)}>
                      <Text style={s.secondaryBtnText}>{t('रद्द करें', 'Cancel', 'Cancel')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[s.primaryBtn, { flex: 1 }]} disabled={submittingId === job.id || Boolean(conflict)} onPress={() => void handleApply(job.id)}>
                      {submittingId === job.id ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={s.primaryBtnText}>{t('आवेदन जमा करें', 'Submit Application', 'Submit')}</Text>}
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <TouchableOpacity style={[s.primaryBtn, Boolean(conflict) && { opacity: 0.45 }]} disabled={Boolean(conflict)} onPress={() => setApplyingJobId(job.id)}>
                  <Text style={s.primaryBtnText}>{t('आवेदन करें', 'Apply for Assignment', 'Apply')}</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })
      )}
    </View>
  );
};

function makeStyles(P: AssessorPalette) {
  return StyleSheet.create({
    card: { backgroundColor: P.white, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: P.border, gap: 10 },
    searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: P.bg, borderWidth: 1, borderColor: P.border, borderRadius: 10, paddingHorizontal: 10, height: 40 },
    searchInput: { flex: 1, fontSize: 13, color: P.text },
    iconBtn: { width: 40, height: 40, borderRadius: 10, borderWidth: 1, borderColor: P.border, backgroundColor: P.bg, alignItems: 'center', justifyContent: 'center' },
    iconBtnActive: { backgroundColor: '#4F46E5', borderColor: '#4F46E5' },
    saveBtn: { width: 32, height: 32, borderRadius: 8, borderWidth: 1, borderColor: P.border, backgroundColor: P.bg, alignItems: 'center', justifyContent: 'center' },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: P.border, backgroundColor: P.bg },
    chipActive: { backgroundColor: '#4F46E5', borderColor: '#4F46E5' },
    chipMode: { backgroundColor: P.indigoSoft, borderColor: P.indigoBorder },
    chipModeText: { color: P.indigo, fontWeight: '800' },
    chipNavy: { backgroundColor: P.isDark ? '#334155' : '#EEF2FF', borderColor: P.indigoBorder },
    chipText: { fontSize: 12, fontWeight: '700', color: P.navy },
    chipTextActive: { color: '#FFFFFF' },
    filterGrid: { gap: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: P.border },
    filterLabel: { fontSize: 12, fontWeight: '700', color: P.navy },
    row2: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    input: { backgroundColor: P.bg, borderWidth: 1, borderColor: P.border, borderRadius: 10, paddingHorizontal: 10, height: 38, fontSize: 13, color: P.text },
    textarea: { height: 70, textAlignVertical: 'top', paddingTop: 8 },
    jobTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
    jobTitle: { fontSize: 15, fontWeight: '800', color: P.navy },
    jobMeta: { fontSize: 12, color: P.textMuted, marginTop: 2, fontWeight: '600' },
    matchBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
    matchText: { fontSize: 12, fontWeight: '800' },
    disclosureGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    discItem: { flex: 1, minWidth: 130, backgroundColor: P.bg, borderRadius: 10, padding: 9, borderWidth: 1, borderColor: P.border },
    discLabel: { fontSize: 11, color: P.textMuted, fontWeight: '700' },
    discVal: { fontSize: 12, color: P.navy, fontWeight: '800', marginTop: 2 },
    detailsToggle: { fontSize: 12, fontWeight: '800', color: P.indigo },
    detailsBox: { backgroundColor: P.bg, borderRadius: 10, padding: 10, gap: 4, borderWidth: 1, borderColor: P.border },
    detailLine: { fontSize: 12, color: P.textMuted, fontWeight: '600' },
    scopeText: { fontSize: 13, color: P.text, lineHeight: 19 },
    reasonsBox: { backgroundColor: P.bg, borderRadius: 10, padding: 10, gap: 4 },
    reasonRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    reasonText: { fontSize: 12, fontWeight: '700' },
    conflictBox: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: P.dangerBg, padding: 9, borderRadius: 10 },
    conflictText: { fontSize: 12, fontWeight: '700', color: P.danger },
    appliedRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: P.indigoSoft, padding: 10, borderRadius: 10 },
    appliedText: { fontSize: 13, fontWeight: '800', color: P.indigo },
    applyForm: { gap: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: P.border },
    primaryBtn: { backgroundColor: '#4F46E5', height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
    primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
    secondaryBtn: { backgroundColor: P.bg, borderWidth: 1, borderColor: P.border, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
    secondaryBtnText: { color: P.navy, fontSize: 13, fontWeight: '700' },
    emptyCard: { backgroundColor: P.white, borderRadius: 14, padding: 30, borderWidth: 1, borderColor: P.border, alignItems: 'center', gap: 8 },
    emptyTitle: { fontSize: 15, fontWeight: '800', color: P.navy },
    emptySub: { fontSize: 12, color: P.textMuted, textAlign: 'center', maxWidth: 360 },
  });
}
