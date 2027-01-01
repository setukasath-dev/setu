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
import { SetuIcon } from '../SetuIcon';
import { ApiService } from '../../services/api';
import { showAppAlert, showAppToast } from '../../utils/appAlert';
import {
  ASSESSOR_PALETTE as P,
  ASSESSOR_SECTORS,
  ASSIGNMENT_TYPES,
  AssessorAssignment,
  AssessorOwnerProfile,
  checkDateOverlap,
  evaluateAssessorJobMatch,
  fmtInr,
  isAssessorJob,
  workModeLabel,
} from './assessorTypes';

interface AssessorMarketplaceTabProps {
  profile: AssessorOwnerProfile;
  jobs: JobPostItem[];
  assignments: AssessorAssignment[];
  loading: boolean;
  isHi: boolean;
  onRefresh: () => Promise<void>;
  onApplied: (assignment: AssessorAssignment) => void;
}

export const AssessorMarketplaceTab: React.FC<AssessorMarketplaceTabProps> = ({
  profile,
  jobs,
  assignments,
  loading,
  isHi,
  onRefresh,
  onApplied,
}) => {
  const t = (hi: string, en: string) => (isHi ? hi : en);

  const [search, setSearch] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [sectorFilter, setSectorFilter] = useState('ALL');
  const [qualFilter, setQualFilter] = useState('');
  const [maxExpFilter, setMaxExpFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [workModeFilter, setWorkModeFilter] = useState('ALL');
  const [dateFromFilter, setDateFromFilter] = useState('');
  const [minFeeFilter, setMinFeeFilter] = useState('');
  const [eligibleOnly, setEligibleOnly] = useState(true);
  const [showFilters, setShowFilters] = useState(false);

  const [applyingJobId, setApplyingJobId] = useState<string | null>(null);
  const [applyNote, setApplyNote] = useState('');
  const [proposedFee, setProposedFee] = useState('');
  const [submittingId, setSubmittingId] = useState<string | null>(null);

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
          return { job: ext, match, existing, conflict };
        }),
    [jobs, profile, assignments, isHi]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const loc = locationFilter.trim().toLowerCase();
    const qual = qualFilter.trim().toLowerCase();
    const maxExp = maxExpFilter.trim() ? Number(maxExpFilter) : null;
    const minFee = minFeeFilter.trim() ? Number(minFeeFilter) : null;

    return assessorJobs
      .filter(({ job, match }) => {
        if (eligibleOnly && !match.eligible) return false;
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
  }, [assessorJobs, eligibleOnly, search, locationFilter, sectorFilter, qualFilter, maxExpFilter, typeFilter, workModeFilter, dateFromFilter, minFeeFilter]);

  const handleApply = async (jobId: string) => {
    setSubmittingId(jobId);
    try {
      const feeNum = proposedFee.trim() ? Number(proposedFee) : null;
      if (feeNum !== null && (!Number.isFinite(feeNum) || feeNum <= 0)) {
        showAppAlert(t('अमान्य शुल्क', 'Invalid fee'), t('सही शुल्क राशि दर्ज करें।', 'Enter a valid fee amount.'));
        setSubmittingId(null);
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
        showAppToast(t('आवेदन जमा हुआ', 'Application submitted'), '', 'success');
      } else {
        showAppAlert(t('आवेदन असफल', 'Could not apply'), res?.error || t('पुनः प्रयास करें।', 'Please try again.'));
      }
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      {/* Search & Filter Toolbar */}
      <View style={s.card}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <View style={s.searchBox}>
            <SetuIcon name="search" size={16} color={P.textMuted} />
            <TextInput
              style={s.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder={t('ऑडिट या असाइनमेंट खोजें', 'Search audits or assignments')}
              placeholderTextColor={P.textMuted}
            />
          </View>
          <TouchableOpacity style={[s.iconBtn, showFilters && s.iconBtnActive]} onPress={() => setShowFilters((p) => !p)}>
            <SetuIcon name="sliders" size={16} color={showFilters ? P.white : P.navy} />
          </TouchableOpacity>
          <TouchableOpacity style={s.iconBtn} onPress={() => void onRefresh()}>
            <SetuIcon name="refresh" size={16} color={P.navy} />
          </TouchableOpacity>
        </View>

        <View style={s.chipWrap}>
          <TouchableOpacity style={[s.chip, eligibleOnly && s.chipActive]} onPress={() => setEligibleOnly(true)}>
            <Text style={[s.chipText, eligibleOnly && s.chipTextActive]}>{t('पात्र अवसर', 'Eligible Matches')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.chip, !eligibleOnly && s.chipActive]} onPress={() => setEligibleOnly(false)}>
            <Text style={[s.chipText, !eligibleOnly && s.chipTextActive]}>{t('सभी ऑडिट अवसर', 'All Audit Jobs')}</Text>
          </TouchableOpacity>
          {(['ALL', 'DISTRICT', 'STATE', 'PAN_INDIA', 'REMOTE'] as const).map((wm) => (
            <TouchableOpacity key={wm} style={[s.chip, workModeFilter === wm && s.chipNavy]} onPress={() => setWorkModeFilter(wm)}>
              <Text style={[s.chipText, workModeFilter === wm && s.chipTextActive]}>
                {wm === 'ALL' ? t('सभी मोड', 'All Modes') : workModeLabel(wm, isHi)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {showFilters && (
          <View style={s.filterGrid}>
            <View style={s.row2}>
              <TextInput style={[s.input, { flex: 1 }]} value={locationFilter} onChangeText={setLocationFilter} placeholder={t('स्थान', 'City or state')} placeholderTextColor={P.textMuted} />
              <TextInput style={[s.input, { flex: 1 }]} value={qualFilter} onChangeText={setQualFilter} placeholder={t('योग्यता', 'Qualification')} placeholderTextColor={P.textMuted} />
            </View>
            <View style={s.row2}>
              <TextInput style={[s.input, { flex: 1 }]} value={maxExpFilter} onChangeText={(v) => setMaxExpFilter(v.replace(/\D/g, ''))} keyboardType="numeric" placeholder={t('अधिकतम अनुभव (वर्ष)', 'Max exp (yrs)')} placeholderTextColor={P.textMuted} />
              <TextInput style={[s.input, { flex: 1 }]} value={minFeeFilter} onChangeText={(v) => setMinFeeFilter(v.replace(/\D/g, ''))} keyboardType="numeric" placeholder={t('न्यूनतम शुल्क (₹)', 'Min fee (₹)')} placeholderTextColor={P.textMuted} />
              <TextInput style={[s.input, { flex: 1 }]} value={dateFromFilter} onChangeText={setDateFromFilter} placeholder="YYYY-MM-DD" placeholderTextColor={P.textMuted} />
            </View>
            <Text style={s.filterLabel}>{t('सेक्टर', 'Sector')}</Text>
            <View style={s.chipWrap}>
              <TouchableOpacity style={[s.chip, sectorFilter === 'ALL' && s.chipActive]} onPress={() => setSectorFilter('ALL')}>
                <Text style={[s.chipText, sectorFilter === 'ALL' && s.chipTextActive]}>{t('सभी', 'All')}</Text>
              </TouchableOpacity>
              {ASSESSOR_SECTORS.map((sec) => (
                <TouchableOpacity key={sec} style={[s.chip, sectorFilter === sec && s.chipActive]} onPress={() => setSectorFilter(sec)}>
                  <Text style={[s.chipText, sectorFilter === sec && s.chipTextActive]}>{sec}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={s.filterLabel}>{t('असाइनमेंट प्रकार', 'Assignment Type')}</Text>
            <View style={s.chipWrap}>
              <TouchableOpacity style={[s.chip, typeFilter === 'ALL' && s.chipActive]} onPress={() => setTypeFilter('ALL')}>
                <Text style={[s.chipText, typeFilter === 'ALL' && s.chipTextActive]}>{t('सभी', 'All')}</Text>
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

      {/* Listings */}
      {loading ? (
        <View style={s.emptyCard}>
          <ActivityIndicator color={P.indigo} size="large" />
          <Text style={s.emptySub}>{t('अवसर लोड हो रहे हैं...', 'Loading assignments...')}</Text>
        </View>
      ) : filtered.length === 0 ? (
        <View style={s.emptyCard}>
          <SetuIcon name="briefcase" size={28} color={P.textMuted} />
          <Text style={s.emptyTitle}>{t('कोई मेल खाने वाला असाइनमेंट नहीं', 'No matching assignments')}</Text>
          <Text style={s.emptySub}>
            {t(
              'नए स्वीकृत ऑडिट अवसर आते ही यहाँ दिखेंगे। फ़िल्टर बदलकर पुनः देख सकते हैं।',
              'Approved audit opportunities appear here automatically. Adjust filters to broaden results.'
            )}
          </Text>
        </View>
      ) : (
        filtered.map(({ job, match, existing, conflict }) => {
          const fee = Number(job.assessmentFee ?? job.budget) || 0;
          const isOpenApply = applyingJobId === job.id;
          return (
            <View key={job.id} style={s.card}>
              <View style={s.jobTop}>
                <View style={{ flex: 1 }}>
                  <Text style={s.jobTitle}>{job.title}</Text>
                  <Text style={s.jobMeta}>
                    {[job.posterCompany || job.customerName, job.sector || t('ऑडिट', 'Audit'), workModeLabel(job.workMode || 'DISTRICT', isHi)].filter(Boolean).join(' • ')}
                  </Text>
                </View>
                <View style={[s.matchBadge, { backgroundColor: match.eligible ? P.successBg : P.warningBg }]}>
                  <Text style={[s.matchText, { color: match.eligible ? P.success : P.warning }]}>
                    {match.score}% {match.eligible ? t('पात्र', 'Match') : t('आंशिक', 'Partial')}
                  </Text>
                </View>
              </View>

              {/* Key Commercial Disclosures BEFORE Acceptance */}
              <View style={s.disclosureGrid}>
                <View style={s.discItem}>
                  <Text style={s.discLabel}>{t('असेसमेंट शुल्क', 'Assessment Fee')}</Text>
                  <Text style={s.discVal}>{fee > 0 ? fmtInr(fee) : (job.rateDisplay || t('परामर्श अनुसार', 'Quote based'))}</Text>
                </View>
                <View style={s.discItem}>
                  <Text style={s.discLabel}>{t('स्थान', 'Location')}</Text>
                  <Text style={s.discVal}>{[job.locality, job.city, job.state].filter(Boolean).join(', ') || t('भारत', 'India')}</Text>
                </View>
                <View style={s.discItem}>
                  <Text style={s.discLabel}>{t('तिथियाँ', 'Dates')}</Text>
                  <Text style={s.discVal}>{job.startDate ? `${job.startDate}${job.endDate ? ` - ${job.endDate}` : ''}` : (job.durationDays ? `${job.durationDays} ${t('दिन', 'days')}` : t('लचीला', 'Flexible'))}</Text>
                </View>
                <View style={s.discItem}>
                  <Text style={s.discLabel}>{t('TA/DA नीति', 'TA/DA Policy')}</Text>
                  <Text style={s.discVal}>{job.taDaPolicy || t('घोषणा प्रतीक्षित', 'Standard policy')}</Text>
                </View>
                <View style={s.discItem}>
                  <Text style={s.discLabel}>{t('यात्रा / आवास', 'Travel / Stay')}</Text>
                  <Text style={s.discVal}>
                    {`${job.travelRequired ? t('यात्रा आवश्यक', 'Travel') : t('स्थानीय', 'Local')} • ${job.accommodationProvided ? t('आवास सहित', 'Stay included') : t('आवास नहीं', 'Self stay')}`}
                  </Text>
                </View>
                <View style={s.discItem}>
                  <Text style={s.discLabel}>{t('भुगतान शर्तें', 'Payment Terms')}</Text>
                  <Text style={s.discVal}>{job.paymentTerms || t('सत्यापन उपरांत', 'Post verification')}</Text>
                </View>
              </View>

              <Text style={s.scopeText}>{job.assignmentScope || job.description}</Text>

              {/* Clear Match Reasons */}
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
                  <Text style={s.conflictText}>
                    {t(`तिथि टकराव: ${conflict.jobTitle}`, `Schedule conflict with ${conflict.jobTitle}`)}
                  </Text>
                </View>
              )}

              {existing ? (
                <View style={s.appliedRow}>
                  <SetuIcon name="check-circle" size={16} color={P.indigo} />
                  <Text style={s.appliedText}>
                    {t('आवेदन किया गया', 'Already Applied')} ({existing.status.replace(/_/g, ' ')})
                  </Text>
                </View>
              ) : isOpenApply ? (
                <View style={s.applyForm}>
                  <TextInput
                    style={[s.input, s.textarea]}
                    multiline
                    value={applyNote}
                    onChangeText={setApplyNote}
                    placeholder={t('प्रासंगिक अनुभव और उपलब्धता लिखें', 'Add relevant audit experience and availability')}
                    placeholderTextColor={P.textMuted}
                  />
                  <TextInput
                    style={s.input}
                    keyboardType="numeric"
                    value={proposedFee}
                    onChangeText={(v) => setProposedFee(v.replace(/\D/g, ''))}
                    placeholder={t('प्रस्तावित शुल्क (वैकल्पिक)', 'Proposed fee ₹ (optional)')}
                    placeholderTextColor={P.textMuted}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity style={s.secondaryBtn} onPress={() => setApplyingJobId(null)}>
                      <Text style={s.secondaryBtnText}>{t('रद्द करें', 'Cancel')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[s.primaryBtn, { flex: 1 }]}
                      disabled={submittingId === job.id || Boolean(conflict)}
                      onPress={() => void handleApply(job.id)}
                    >
                      {submittingId === job.id ? (
                        <ActivityIndicator color={P.white} size="small" />
                      ) : (
                        <Text style={s.primaryBtnText}>{t('आवेदन जमा करें', 'Submit Application')}</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <TouchableOpacity
                  style={[s.primaryBtn, Boolean(conflict) && { opacity: 0.45 }]}
                  disabled={Boolean(conflict)}
                  onPress={() => setApplyingJobId(job.id)}
                >
                  <Text style={s.primaryBtnText}>{t('आवेदन करें', 'Apply for Assignment')}</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })
      )}
    </View>
  );
};

const s = StyleSheet.create({
  card: { backgroundColor: P.white, borderRadius: 14, padding: 15, borderWidth: 1, borderColor: P.border, gap: 10 },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: P.bg, borderWidth: 1, borderColor: P.border, borderRadius: 10, paddingHorizontal: 10, height: 40 },
  searchInput: { flex: 1, fontSize: 13, color: P.text },
  iconBtn: { width: 40, height: 40, borderRadius: 10, borderWidth: 1, borderColor: P.border, backgroundColor: P.bg, alignItems: 'center', justifyContent: 'center' },
  iconBtnActive: { backgroundColor: P.indigo, borderColor: P.indigo },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: P.border, backgroundColor: P.bg },
  chipActive: { backgroundColor: P.indigo, borderColor: P.indigo },
  chipNavy: { backgroundColor: P.navy, borderColor: P.navy },
  chipText: { fontSize: 12, fontWeight: '700', color: P.navy },
  chipTextActive: { color: P.white },
  filterGrid: { gap: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: P.border },
  filterLabel: { fontSize: 12, fontWeight: '700', color: P.navy },
  row2: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  input: { backgroundColor: P.bg, borderWidth: 1, borderColor: P.border, borderRadius: 10, paddingHorizontal: 10, height: 38, fontSize: 13, color: P.text },
  textarea: { height: 70, textAlignVertical: 'top', paddingTop: 8 },
  jobTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  jobTitle: { fontSize: 15, fontWeight: '800', color: P.navy },
  jobMeta: { fontSize: 12, color: P.textMuted, marginTop: 2, fontWeight: '600' },
  matchBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  matchText: { fontSize: 12, fontWeight: '800' },
  disclosureGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  discItem: { flex: 1, minWidth: 140, backgroundColor: P.bg, borderRadius: 10, padding: 9, borderWidth: 1, borderColor: P.border },
  discLabel: { fontSize: 11, color: P.textMuted, fontWeight: '700' },
  discVal: { fontSize: 12, color: P.navy, fontWeight: '800', marginTop: 2 },
  scopeText: { fontSize: 13, color: '#334155', lineHeight: 19 },
  reasonsBox: { backgroundColor: P.bg, borderRadius: 10, padding: 10, gap: 4 },
  reasonRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  reasonText: { fontSize: 12, fontWeight: '700' },
  conflictBox: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: P.dangerBg, padding: 9, borderRadius: 10 },
  conflictText: { fontSize: 12, fontWeight: '700', color: P.danger },
  appliedRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: P.indigoSoft, padding: 10, borderRadius: 10 },
  appliedText: { fontSize: 13, fontWeight: '800', color: P.indigo },
  applyForm: { gap: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: P.border },
  primaryBtn: { backgroundColor: P.indigo, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  primaryBtnText: { color: P.white, fontSize: 13, fontWeight: '800' },
  secondaryBtn: { backgroundColor: P.bg, borderWidth: 1, borderColor: P.border, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  secondaryBtnText: { color: P.navy, fontSize: 13, fontWeight: '700' },
  emptyCard: { backgroundColor: P.white, borderRadius: 14, padding: 32, borderWidth: 1, borderColor: P.border, alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: P.navy },
  emptySub: { fontSize: 12, color: P.textMuted, textAlign: 'center', maxWidth: 360 },
});
