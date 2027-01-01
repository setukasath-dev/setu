import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { SetuIcon } from '../SetuIcon';
import { ApiService } from '../../services/api';
import { detectLiveGpsLocation } from '../../utils/liveLocation';
import { pickDocumentFile } from '../../utils/mediaPicker';
import { showAppAlert, showAppToast } from '../../utils/appAlert';
import {
  ASSESSOR_PALETTE as P,
  AssessorAssignment,
  AssignmentStatus,
  checkDateOverlap,
  fmtInr,
  statusMeta,
} from './assessorTypes';

interface AssessorAssignmentsTabProps {
  assignments: AssessorAssignment[];
  loading: boolean;
  isHi: boolean;
  onUpdated: (next: AssessorAssignment) => void;
}

const FILTER_GROUPS: { id: string; en: string; hi: string; statuses?: AssignmentStatus[] }[] = [
  { id: 'ALL', en: 'All', hi: 'सभी' },
  { id: 'APPLIED', en: 'Applied', hi: 'आवेदित', statuses: ['APPLIED', 'SHORTLISTED'] },
  { id: 'ASSIGNED', en: 'Assigned', hi: 'आवंटित', statuses: ['ASSIGNED', 'ACCEPTED'] },
  { id: 'IN_PROGRESS', en: 'Active', hi: 'सक्रिय', statuses: ['IN_PROGRESS', 'REVISION_REQUESTED'] },
  { id: 'SUBMITTED', en: 'In Review', hi: 'समीक्षाधीन', statuses: ['SUBMITTED', 'UNDER_REVIEW'] },
  { id: 'COMPLETED', en: 'Completed', hi: 'पूर्ण', statuses: ['COMPLETED'] },
  { id: 'CANCELLED', en: 'Cancelled', hi: 'रद्द', statuses: ['CANCELLED'] },
];

export const AssessorAssignmentsTab: React.FC<AssessorAssignmentsTabProps> = ({
  assignments,
  loading,
  isHi,
  onUpdated,
}) => {
  const t = (hi: string, en: string) => (isHi ? hi : en);
  const [group, setGroup] = useState('ALL');
  const [viewMode, setViewMode] = useState<'LIST' | 'CALENDAR'>('LIST');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reportDrafts, setReportDrafts] = useState<Record<string, string>>({});
  const [tadaDrafts, setTadaDrafts] = useState<Record<string, { amount: string; note: string }>>({});

  const visible = useMemo(() => {
    const g = FILTER_GROUPS.find((x) => x.id === group);
    if (!g || !g.statuses) return assignments;
    return assignments.filter((a) => g.statuses!.includes(a.status));
  }, [assignments, group]);

  const scheduled = useMemo(
    () =>
      assignments
        .filter((a) => a.startDate && a.status !== 'CANCELLED')
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [assignments]
  );

  const handleTransition = async (a: AssessorAssignment, nextStatus: AssignmentStatus, extra: Record<string, any> = {}) => {
    setBusyId(a.id);
    try {
      const res = await ApiService.transitionAssessorAssignment(a.id, { status: nextStatus, ...extra });
      if (res?.success && res.assignment) {
        onUpdated(res.assignment);
        showAppToast(t('स्थिति अपडेट हुई', 'Status updated'), statusMeta(nextStatus, isHi).label, 'success');
      } else {
        showAppAlert(t('कार्रवाई विफल', 'Action failed'), res?.error || t('स्थिति नहीं बदली जा सकी।', 'Could not update assignment status.'));
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleGeoCheckIn = async (a: AssessorAssignment) => {
    setBusyId(a.id);
    try {
      const loc = await detectLiveGpsLocation();
      if (!loc.ok || !Number.isFinite(loc.lat) || !Number.isFinite(loc.lng)) {
        showAppAlert(t('GPS आवश्यक', 'GPS Required'), loc.error || t('चेक-इन के लिए लोकेशन अनुमति दें।', 'Allow location access for geo-tagged check-in.'));
        setBusyId(null);
        return;
      }
      await handleTransition(a, 'IN_PROGRESS', {
        label: 'Geo-Tagged Check-In',
        checkIn: { lat: loc.lat, lng: loc.lng, address: loc.formattedLocation || '' },
      });
    } catch (e: any) {
      showAppAlert(t('त्रुटि', 'Error'), e?.message || 'GPS check-in failed');
      setBusyId(null);
    }
  };

  const handleUploadEvidence = async (a: AssessorAssignment, kind: 'PHOTO' | 'REPORT' | 'RECEIPT') => {
    setBusyId(a.id);
    try {
      const picked = await pickDocumentFile();
      if (!picked || !picked.base64) {
        setBusyId(null);
        return;
      }
      const up = await ApiService.uploadFile(picked.base64, picked.name, 'kyc', true, a.id);
      if (!up?.success) {
        showAppAlert(t('अपलोड विफल', 'Upload failed'), up?.error || t('फाइल अपलोड नहीं हुई।', 'Upload failed.'));
        setBusyId(null);
        return;
      }
      const loc = await detectLiveGpsLocation().catch(() => ({ ok: false } as any));
      const res = await ApiService.addAssessorEvidence(a.id, {
        fileRef: up.privateRef || up.filename,
        fileName: picked.name,
        label: kind,
        kind,
        lat: loc?.ok ? loc.lat : null,
        lng: loc?.ok ? loc.lng : null,
      });
      if (res?.success && res.assignment) {
        onUpdated(res.assignment);
        showAppToast(t('साक्ष्य अपलोड हुआ', 'Evidence uploaded'), picked.name, 'success');
      } else {
        showAppAlert(t('त्रुटि', 'Error'), res?.error || t('साक्ष्य सहेजा नहीं गया।', 'Could not save evidence.'));
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitReport = async (a: AssessorAssignment) => {
    const summary = (reportDrafts[a.id] ?? a.reportSummary ?? '').trim();
    if (summary.length < 10) {
      showAppAlert(t('रिपोर्ट आवश्यक', 'Report required'), t('कम से कम 10 अक्षर की रिपोर्ट लिखें।', 'Enter at least 10 characters in the report summary.'));
      return;
    }
    setBusyId(a.id);
    try {
      const loc = await detectLiveGpsLocation().catch(() => ({ ok: false } as any));
      await handleTransition(a, 'SUBMITTED', {
        label: a.status === 'REVISION_REQUESTED' ? 'Revised Report Submitted' : 'Assessment Submitted',
        reportSummary: summary,
        ...(loc?.ok && Number.isFinite(loc.lat) && Number.isFinite(loc.lng)
          ? { checkOut: { lat: loc.lat, lng: loc.lng, address: loc.formattedLocation || '' } }
          : {}),
      });
    } catch (e: any) {
      showAppAlert(t('त्रुटि', 'Error'), e?.message || 'Submission failed');
      setBusyId(null);
    }
  };

  const handleClaimTada = async (a: AssessorAssignment) => {
    const draft = tadaDrafts[a.id] || { amount: String(a.taDaClaimed || ''), note: '' };
    const amt = Number(draft.amount);
    if (!Number.isFinite(amt) || amt < 0) {
      showAppAlert(t('अमान्य राशि', 'Invalid amount'), t('सही TA/DA राशि दर्ज करें।', 'Enter a valid TA/DA amount.'));
      return;
    }
    setBusyId(a.id);
    try {
      const res = await ApiService.submitAssessorTadaClaim(a.id, { amount: amt, note: draft.note });
      if (res?.success && res.assignment) {
        onUpdated(res.assignment);
        showAppToast(t('TA/DA दावा भेजा गया', 'TA/DA claim submitted'), fmtInr(amt), 'success');
      } else {
        showAppAlert(t('त्रुटि', 'Error'), res?.error || 'Failed');
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={s.card}>
        <View style={s.toolbarTop}>
          <Text style={s.cardTitle}>{t('असाइनमेंट और शेड्यूल', 'Assignments and Schedule')}</Text>
          <View style={s.segWrap}>
            <TouchableOpacity style={[s.segBtn, viewMode === 'LIST' && s.segActive]} onPress={() => setViewMode('LIST')}>
              <Text style={[s.segText, viewMode === 'LIST' && s.segTextActive]}>{t('सूची', 'List')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.segBtn, viewMode === 'CALENDAR' && s.segActive]} onPress={() => setViewMode('CALENDAR')}>
              <Text style={[s.segText, viewMode === 'CALENDAR' && s.segTextActive]}>{t('कैलेंडर', 'Calendar')}</Text>
            </TouchableOpacity>
          </View>
        </View>
        {viewMode === 'LIST' && (
          <View style={s.chipWrap}>
            {FILTER_GROUPS.map((g) => (
              <TouchableOpacity key={g.id} style={[s.chip, group === g.id && s.chipActive]} onPress={() => setGroup(g.id)}>
                <Text style={[s.chipText, group === g.id && s.chipTextActive]}>{isHi ? g.hi : g.en}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {loading ? (
        <View style={s.emptyCard}>
          <ActivityIndicator color={P.indigo} size="large" />
        </View>
      ) : viewMode === 'CALENDAR' ? (
        scheduled.length === 0 ? (
          <View style={s.emptyCard}>
            <SetuIcon name="calendar" size={28} color={P.textMuted} />
            <Text style={s.emptyTitle}>{t('कोई निर्धारित असाइनमेंट नहीं', 'No scheduled assignments')}</Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {scheduled.map((a) => {
              const overlap = scheduled.find((b) => b.id !== a.id && checkDateOverlap(a.startDate, a.endDate, b.startDate, b.endDate));
              const meta = statusMeta(a.status, isHi);
              return (
                <View key={a.id} style={[s.card, overlap && { borderColor: P.danger }]}>
                  <View style={s.toolbarTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.dateTitle}>{a.startDate}{a.endDate && a.endDate !== a.startDate ? ` → ${a.endDate}` : ''}</Text>
                      <Text style={s.jobTitle}>{a.jobTitle}</Text>
                      <Text style={s.meta}>{a.location}</Text>
                    </View>
                    <View style={[s.badge, { backgroundColor: meta.bg }]}>
                      <Text style={[s.badgeText, { color: meta.color }]}>{meta.label}</Text>
                    </View>
                  </View>
                  {overlap && (
                    <Text style={s.conflictText}>
                      {t(`टकराव: ${overlap.jobTitle}`, `Schedule conflict with ${overlap.jobTitle}`)}
                    </Text>
                  )}
                </View>
              );
            })}
          </View>
        )
      ) : visible.length === 0 ? (
        <View style={s.emptyCard}>
          <SetuIcon name="clipboard-list" size={28} color={P.textMuted} />
          <Text style={s.emptyTitle}>{t('यहाँ कोई असाइनमेंट नहीं', 'No assignments in this stage')}</Text>
        </View>
      ) : (
        visible.map((a) => {
          const meta = statusMeta(a.status, isHi);
          const isBusy = busyId === a.id;
          const tada = tadaDrafts[a.id] || { amount: String(a.taDaClaimed || ''), note: '' };
          return (
            <View key={a.id} style={s.card}>
              <View style={s.toolbarTop}>
                <View style={{ flex: 1 }}>
                  <Text style={s.jobTitle}>{a.jobTitle}</Text>
                  <Text style={s.meta}>
                    {[a.clientName, a.location, a.startDate].filter(Boolean).join(' • ')}
                  </Text>
                </View>
                <View style={[s.badge, { backgroundColor: meta.bg }]}>
                  <Text style={[s.badgeText, { color: meta.color }]}>{meta.label}</Text>
                </View>
              </View>

              <View style={s.kvRow}>
                <Text style={s.kvSmall}>{t('शुल्क', 'Fee')}: {fmtInr(a.assessmentFee)}</Text>
                <Text style={s.kvSmall}>TA/DA: {fmtInr(a.taDaClaimed)}</Text>
                <Text style={s.kvSmall}>{t('साक्ष्य', 'Evidence')}: {a.evidence?.length || 0}</Text>
              </View>

              {a.status === 'REVISION_REQUESTED' && Boolean(a.revisionNotes) && (
                <View style={s.warnBox}>
                  <Text style={s.warnTitle}>{t('संशोधन निर्देश', 'Revision Requested')}</Text>
                  <Text style={s.warnText}>{a.revisionNotes}</Text>
                </View>
              )}

              {a.checkIn && (
                <Text style={s.geoText}>
                  {t('चेक-इन', 'Check-in')}: {a.checkIn.lat.toFixed(4)}, {a.checkIn.lng.toFixed(4)} • {new Date(a.checkIn.timestamp).toLocaleString()}
                </Text>
              )}
              {a.checkOut && (
                <Text style={s.geoText}>
                  {t('चेक-आउट', 'Check-out')}: {a.checkOut.lat.toFixed(4)}, {a.checkOut.lng.toFixed(4)} • {new Date(a.checkOut.timestamp).toLocaleString()}
                </Text>
              )}

              {/* Actions strictly matched to allowed Assessor transitions */}
              {a.status === 'ASSIGNED' && (
                <View style={s.actionRow}>
                  <TouchableOpacity style={s.dangerBtn} disabled={isBusy} onPress={() => void handleTransition(a, 'CANCELLED')}>
                    <Text style={s.dangerBtnText}>{t('अस्वीकार करें', 'Decline')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[s.primaryBtn, { flex: 1 }]} disabled={isBusy} onPress={() => void handleTransition(a, 'ACCEPTED')}>
                    <Text style={s.primaryBtnText}>{t('असाइनमेंट स्वीकारें', 'Accept Assignment')}</Text>
                  </TouchableOpacity>
                </View>
              )}

              {a.status === 'APPLIED' && (
                <TouchableOpacity style={s.dangerBtn} disabled={isBusy} onPress={() => void handleTransition(a, 'CANCELLED')}>
                  <Text style={s.dangerBtnText}>{t('आवेदन वापस लें', 'Withdraw Application')}</Text>
                </TouchableOpacity>
              )}

              {a.status === 'ACCEPTED' && (
                <TouchableOpacity style={s.primaryBtn} disabled={isBusy} onPress={() => void handleGeoCheckIn(a)}>
                  {isBusy ? (
                    <ActivityIndicator color={P.white} size="small" />
                  ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <SetuIcon name="navigation" size={16} color={P.white} />
                      <Text style={s.primaryBtnText}>{t('GPS चेक-इन और कार्य शुरू करें', 'Geo-Tagged Check-In & Start')}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              )}

              {(a.status === 'IN_PROGRESS' || a.status === 'REVISION_REQUESTED') && (
                <View style={s.execBox}>
                  <View style={s.actionRow}>
                    <TouchableOpacity style={s.secondaryBtn} disabled={isBusy} onPress={() => void handleUploadEvidence(a, 'PHOTO')}>
                      <SetuIcon name="camera" size={14} color={P.indigo} />
                      <Text style={s.secondaryBtnText}>{t('फोटो साक्ष्य', 'Photo')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.secondaryBtn} disabled={isBusy} onPress={() => void handleUploadEvidence(a, 'REPORT')}>
                      <SetuIcon name="file-text" size={14} color={P.indigo} />
                      <Text style={s.secondaryBtnText}>{t('PDF रिपोर्ट', 'PDF Report')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.secondaryBtn} disabled={isBusy} onPress={() => void handleUploadEvidence(a, 'RECEIPT')}>
                      <SetuIcon name="receipt" size={14} color={P.indigo} />
                      <Text style={s.secondaryBtnText}>{t('TA/DA बिल', 'Receipt')}</Text>
                    </TouchableOpacity>
                  </View>

                  <TextInput
                    style={[s.input, s.textarea]}
                    multiline
                    value={reportDrafts[a.id] ?? a.reportSummary ?? ''}
                    onChangeText={(v) => setReportDrafts((p) => ({ ...p, [a.id]: v }))}
                    placeholder={t('मूल्यांकन रिपोर्ट सारांश लिखें (न्यूनतम 10 अक्षर)', 'Write assessment report summary (min 10 chars)')}
                    placeholderTextColor={P.textMuted}
                  />

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      style={[s.input, { width: 120 }]}
                      keyboardType="numeric"
                      value={tada.amount}
                      onChangeText={(v) => setTadaDrafts((p) => ({ ...p, [a.id]: { ...tada, amount: v.replace(/\D/g, '') } }))}
                      placeholder="TA/DA ₹"
                      placeholderTextColor={P.textMuted}
                    />
                    <TouchableOpacity style={[s.secondaryBtn, { flex: 1 }]} disabled={isBusy} onPress={() => void handleClaimTada(a)}>
                      <Text style={s.secondaryBtnText}>{t('TA/DA दावा करें', 'Submit TA/DA')}</Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity style={s.primaryBtn} disabled={isBusy} onPress={() => void handleSubmitReport(a)}>
                    {isBusy ? <ActivityIndicator color={P.white} size="small" /> : <Text style={s.primaryBtnText}>{t('चेक-आउट व रिपोर्ट जमा करें', 'Check-Out & Submit Report')}</Text>}
                  </TouchableOpacity>
                </View>
              )}

              {/* Timeline */}
              {Array.isArray(a.timeline) && a.timeline.length > 0 && (
                <View style={s.timelineBox}>
                  {a.timeline.slice(-3).map((ev, i) => (
                    <Text key={i} style={s.timelineText}>
                      • {ev.label} ({ev.actorRole}) — {new Date(ev.timestamp).toLocaleDateString()}
                    </Text>
                  ))}
                </View>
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
  toolbarTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: P.navy },
  segWrap: { flexDirection: 'row', backgroundColor: P.surfaceAlt, borderRadius: 10, padding: 3, gap: 2 },
  segBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  segActive: { backgroundColor: P.white },
  segText: { fontSize: 12, fontWeight: '700', color: P.textMuted },
  segTextActive: { color: P.navy },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: P.border, backgroundColor: P.bg },
  chipActive: { backgroundColor: P.indigo, borderColor: P.indigo },
  chipText: { fontSize: 12, fontWeight: '700', color: P.navy },
  chipTextActive: { color: P.white },
  dateTitle: { fontSize: 12, fontWeight: '800', color: P.indigo },
  jobTitle: { fontSize: 15, fontWeight: '800', color: P.navy },
  meta: { fontSize: 12, color: P.textMuted, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  kvRow: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  kvSmall: { fontSize: 12, fontWeight: '700', color: '#334155' },
  geoText: { fontSize: 12, color: P.info, fontWeight: '600' },
  conflictText: { fontSize: 12, fontWeight: '700', color: P.danger },
  warnBox: { backgroundColor: P.warningBg, padding: 10, borderRadius: 10, gap: 2 },
  warnTitle: { fontSize: 12, fontWeight: '800', color: P.warning },
  warnText: { fontSize: 12, color: '#78350F' },
  execBox: { gap: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: P.border },
  actionRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  input: { backgroundColor: P.bg, borderWidth: 1, borderColor: P.border, borderRadius: 10, paddingHorizontal: 10, height: 38, fontSize: 13, color: P.text },
  textarea: { height: 74, textAlignVertical: 'top', paddingTop: 8 },
  primaryBtn: { backgroundColor: P.indigo, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  primaryBtnText: { color: P.white, fontSize: 13, fontWeight: '800' },
  secondaryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: P.indigoSoft, borderWidth: 1, borderColor: P.indigoBorder, height: 38, borderRadius: 10, paddingHorizontal: 12 },
  secondaryBtnText: { color: P.indigo, fontSize: 12, fontWeight: '800' },
  dangerBtn: { borderWidth: 1, borderColor: '#FCA5A5', backgroundColor: P.dangerBg, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  dangerBtnText: { color: P.danger, fontSize: 13, fontWeight: '800' },
  timelineBox: { paddingTop: 8, borderTopWidth: 1, borderTopColor: P.border, gap: 2 },
  timelineText: { fontSize: 11, color: P.textMuted },
  emptyCard: { backgroundColor: P.white, borderRadius: 14, padding: 32, borderWidth: 1, borderColor: P.border, alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: P.navy },
});
