import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Language } from '../../i18n/translations';
import { SetuIcon } from '../SetuIcon';
import { ApiService } from '../../services/api';
import { detectLiveGpsLocation } from '../../utils/liveLocation';
import { pickDocumentFile } from '../../utils/mediaPicker';
import { showAppAlert, showAppToast } from '../../utils/appAlert';
import {
  AssessorAssignment,
  AssessorPalette,
  AssignmentStatus,
  checkDateOverlap,
  fmtInr,
  getAssessorPalette,
  humanRoleActorLabel,
  isHiLang,
  statusMeta,
  trAssessor,
} from './assessorTypes';

interface AssessorAssignmentsTabProps {
  assignments: AssessorAssignment[];
  loading: boolean;
  language: Language;
  isDark: boolean;
  onUpdated: (next: AssessorAssignment) => void;
}

const FILTER_GROUPS: { id: string; en: string; hi: string; hg: string; statuses?: AssignmentStatus[] }[] = [
  { id: 'ALL', en: 'All', hi: 'सभी', hg: 'Sab' },
  { id: 'APPLIED', en: 'Applied', hi: 'आवेदित', hg: 'Applied', statuses: ['APPLIED', 'SHORTLISTED'] },
  { id: 'ASSIGNED', en: 'Assigned', hi: 'आवंटित', hg: 'Assigned', statuses: ['ASSIGNED', 'ACCEPTED'] },
  { id: 'IN_PROGRESS', en: 'Active', hi: 'सक्रिय', hg: 'Active', statuses: ['IN_PROGRESS', 'REVISION_REQUESTED'] },
  { id: 'SUBMITTED', en: 'In Review', hi: 'समीक्षाधीन', hg: 'Review', statuses: ['SUBMITTED', 'UNDER_REVIEW'] },
  { id: 'COMPLETED', en: 'Completed', hi: 'पूर्ण', hg: 'Done', statuses: ['COMPLETED'] },
  { id: 'CANCELLED', en: 'Cancelled', hi: 'रद्द', hg: 'Cancelled', statuses: ['CANCELLED'] },
];

export const AssessorAssignmentsTab: React.FC<AssessorAssignmentsTabProps> = ({
  assignments,
  loading,
  language,
  isDark,
  onUpdated,
}) => {
  const P = useMemo(() => getAssessorPalette(isDark), [isDark]);
  const s = useMemo(() => makeStyles(P), [P]);
  const isHi = isHiLang(language);
  const t = (hi: string, en: string, hg?: string) => trAssessor(language, hi, en, hg);

  const [group, setGroup] = useState('ALL');
  const [viewMode, setViewMode] = useState<'LIST' | 'CALENDAR'>('LIST');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reportDrafts, setReportDrafts] = useState<Record<string, string>>({});
  const [reportFiles, setReportFiles] = useState<Record<string, { fileRef: string; fileName: string }>>({});
  const [tadaDrafts, setTadaDrafts] = useState<Record<string, { amount: string; note: string }>>({});
  const [cancelOpenId, setCancelOpenId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [calMonthOffset, setCalMonthOffset] = useState(0);
  const [disputeOpenId, setDisputeOpenId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [fullHistoryIds, setFullHistoryIds] = useState<Record<string, boolean>>({});

  const visible = useMemo(() => {
    const g = FILTER_GROUPS.find((x) => x.id === group);
    if (!g || !g.statuses) return assignments;
    return assignments.filter((a) => g.statuses!.includes(a.status));
  }, [assignments, group]);

  const scheduled = useMemo(
    () => assignments.filter((a) => a.startDate && a.status !== 'CANCELLED').sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [assignments]
  );

  const handleTransition = async (a: AssessorAssignment, nextStatus: AssignmentStatus, extra: Record<string, any> = {}) => {
    setBusyId(a.id);
    try {
      const res = await ApiService.transitionAssessorAssignment(a.id, { status: nextStatus, ...extra });
      if (res?.success && res.assignment) {
        onUpdated(res.assignment);
        setCancelOpenId(null);
        setCancelReason('');
        showAppToast(t('स्थिति अपडेट हुई', 'Status updated', 'Status updated'), statusMeta(nextStatus, isHi).label, 'success');
      } else {
        showAppAlert(t('कार्रवाई विफल', 'Action failed', 'Failed'), res?.error || 'Could not update assignment status.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCancel = async (a: AssessorAssignment) => {
    if (cancelReason.trim().length < 5) {
      showAppAlert(t('कारण लिखें', 'Reason required', 'Reason likhein'), t('कम से कम 5 अक्षर में कारण लिखें।', 'Enter at least 5 characters for cancellation reason.', 'Min 5 chars reason likhein.'));
      return;
    }
    await handleTransition(a, 'CANCELLED', { requireReason: true, cancellationReason: cancelReason.trim(), note: cancelReason.trim() });
  };

  const handleRaiseDispute = async (a: AssessorAssignment) => {
    if (disputeReason.trim().length < 10) {
      showAppAlert(t('विवरण लिखें', 'Details required', 'Details likhein'), t('कम से कम 10 अक्षर लिखें।', 'Describe the issue in at least 10 characters.', 'Min 10 chars likhein.'));
      return;
    }
    setBusyId(a.id);
    try {
      const res = await ApiService.raiseAssessorDispute(a.id, disputeReason.trim());
      if (res?.success && res.assignment) {
        onUpdated(res.assignment);
        setDisputeOpenId(null);
        setDisputeReason('');
        showAppToast(t('शिकायत दर्ज हुई', 'Dispute raised', 'Dispute raised'), '', 'info');
      } else {
        showAppAlert(t('त्रुटि', 'Error', 'Error'), res?.error || 'Could not raise dispute.');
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
        showAppAlert(t('GPS आवश्यक', 'GPS Required', 'GPS Zaroori'), loc.error || 'Allow location access for geo-tagged check-in.');
        return;
      }
      await handleTransition(a, 'IN_PROGRESS', {
        label: 'Geo-Tagged Check-In',
        checkIn: { lat: loc.lat, lng: loc.lng, accuracyMeters: loc.accuracyMeters, address: loc.formattedLocation || '' },
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleUploadEvidence = async (a: AssessorAssignment, kind: 'PHOTO' | 'REPORT' | 'RECEIPT') => {
    setBusyId(a.id);
    try {
      const picked = await pickDocumentFile();
      if (!picked || !picked.base64) return;
      const up = await ApiService.uploadFile(picked.base64, picked.name, 'kyc', true, a.id);
      if (!up?.success) {
        showAppAlert(t('अपलोड विफल', 'Upload failed', 'Upload fail'), up?.error || 'Upload failed.');
        return;
      }
      const fileRef = up.privateRef || up.filename;
      if (kind === 'REPORT') {
        setReportFiles((p) => ({ ...p, [a.id]: { fileRef, fileName: picked.name } }));
      }
      const loc = await detectLiveGpsLocation().catch(() => ({ ok: false } as any));
      const res = await ApiService.addAssessorEvidence(a.id, {
        fileRef,
        fileName: picked.name,
        label: kind,
        kind,
        lat: loc?.ok ? loc.lat : null,
        lng: loc?.ok ? loc.lng : null,
      });
      if (res?.success && res.assignment) {
        onUpdated(res.assignment);
        showAppToast(t('साक्ष्य अपलोड हुआ', 'Evidence uploaded', 'Uploaded'), picked.name, 'success');
      } else {
        showAppAlert(t('त्रुटि', 'Error', 'Error'), res?.error || 'Could not save evidence.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitReport = async (a: AssessorAssignment) => {
    const summary = (reportDrafts[a.id] ?? a.reportSummary ?? '').trim();
    if (summary.length < 10) {
      showAppAlert(t('रिपोर्ट आवश्यक', 'Report required', 'Report zaroori'), t('कम से कम 10 अक्षर लिखें।', 'Enter at least 10 characters in the report summary.', 'Min 10 chars likhein.'));
      return;
    }
    setBusyId(a.id);
    try {
      const loc = await detectLiveGpsLocation().catch(() => ({ ok: false } as any));
      const rf = reportFiles[a.id];
      await handleTransition(a, 'SUBMITTED', {
        label: a.status === 'REVISION_REQUESTED' ? 'Revised Report Submitted' : 'Assessment Submitted',
        reportSummary: summary,
        ...(rf ? { reportFileRef: rf.fileRef, reportFileName: rf.fileName } : {}),
        ...(loc?.ok && Number.isFinite(loc.lat) && Number.isFinite(loc.lng)
          ? { checkOut: { lat: loc.lat, lng: loc.lng, accuracyMeters: loc.accuracyMeters, address: loc.formattedLocation || '' } }
          : {}),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimTada = async (a: AssessorAssignment) => {
    const draft = tadaDrafts[a.id] || { amount: String(a.taDaClaimed || ''), note: '' };
    const amt = Number(draft.amount);
    if (!Number.isFinite(amt) || amt < 0) {
      showAppAlert(t('अमान्य राशि', 'Invalid amount', 'Invalid amount'), t('सही TA/DA राशि दर्ज करें।', 'Enter a valid TA/DA amount.', 'Valid amount daalein.'));
      return;
    }
    setBusyId(a.id);
    try {
      const res = await ApiService.submitAssessorTadaClaim(a.id, { amount: amt, note: draft.note });
      if (res?.success && res.assignment) {
        onUpdated(res.assignment);
        showAppToast(t('TA/DA दावा भेजा गया', 'TA/DA claim submitted', 'TA/DA submitted'), fmtInr(amt), 'success');
      } else {
        showAppAlert(t('त्रुटि', 'Error', 'Error'), res?.error || 'Failed');
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={s.card}>
        <View style={s.toolbarTop}>
          <Text style={s.cardTitle}>{t('असाइनमेंट और शेड्यूल', 'Assignments & Schedule', 'Work & Schedule')}</Text>
          <View style={s.segWrap}>
            <TouchableOpacity style={[s.segBtn, viewMode === 'LIST' && s.segActive]} onPress={() => setViewMode('LIST')}>
              <Text style={[s.segText, viewMode === 'LIST' && s.segTextActive]}>{t('सूची', 'List', 'List')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.segBtn, viewMode === 'CALENDAR' && s.segActive]} onPress={() => setViewMode('CALENDAR')}>
              <Text style={[s.segText, viewMode === 'CALENDAR' && s.segTextActive]}>{t('कैलेंडर', 'Calendar', 'Calendar')}</Text>
            </TouchableOpacity>
          </View>
        </View>
        {viewMode === 'LIST' && (
          <View style={s.chipWrap}>
            {FILTER_GROUPS.map((g) => (
              <TouchableOpacity key={g.id} style={[s.chip, group === g.id && s.chipActive]} onPress={() => setGroup(g.id)}>
                <Text style={[s.chipText, group === g.id && s.chipTextActive]}>{trAssessor(language, g.hi, g.en, g.hg)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {loading ? (
        <View style={s.emptyCard}><ActivityIndicator color={P.indigo} size="large" /></View>
      ) : viewMode === 'CALENDAR' ? (
        (() => {
          const base = new Date();
          const viewDate = new Date(base.getFullYear(), base.getMonth() + calMonthOffset, 1);
          const year = viewDate.getFullYear();
          const month = viewDate.getMonth();
          const monthLabel = viewDate.toLocaleString(isHi ? 'hi-IN' : 'en-IN', { month: 'long', year: 'numeric' });
          const firstDay = viewDate.getDay();
          const daysInMonth = new Date(year, month + 1, 0).getDate();
          const cells: (number | null)[] = [...Array(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
          const hasWork = (day: number) => {
            const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            return scheduled.some((a) => a.startDate && a.startDate <= iso && (a.endDate || a.startDate) >= iso);
          };
          return (
            <View style={{ gap: 10 }}>
              <View style={s.card}>
                <View style={s.toolbarTop}>
                  <TouchableOpacity style={s.segBtn} onPress={() => setCalMonthOffset((x) => x - 1)}>
                    <Text style={s.segText}>‹</Text>
                  </TouchableOpacity>
                  <Text style={s.cardTitle}>{monthLabel}</Text>
                  <TouchableOpacity style={s.segBtn} onPress={() => setCalMonthOffset((x) => x + 1)}>
                    <Text style={s.segText}>›</Text>
                  </TouchableOpacity>
                </View>
                <View style={{ flexDirection: 'row' }}>
                  {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                    <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', color: P.textMuted, paddingVertical: 4 }}>{d}</Text>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  {cells.map((day, idx) => {
                    const marked = day ? hasWork(day) : false;
                    return (
                      <View key={idx} style={{ width: '14.285%', alignItems: 'center', paddingVertical: 6 }}>
                        {day ? (
                          <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: marked ? '#4F46E5' : 'transparent' }}>
                            <Text style={{ fontSize: 12, fontWeight: marked ? '800' : '600', color: marked ? '#FFFFFF' : P.text }}>{day}</Text>
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              </View>
              {scheduled.length === 0 ? (
                <View style={s.emptyCard}>
                  <SetuIcon name="calendar" size={24} color={P.textMuted} />
                  <Text style={s.emptyTitle}>{t('कोई निर्धारित असाइनमेंट नहीं', 'No scheduled assignments', 'Koi scheduled work nahi')}</Text>
                </View>
              ) : (
                scheduled.map((a) => {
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
                      {overlap && <Text style={s.conflictText}>{t(`टकराव: ${overlap.jobTitle}`, `Conflict with ${overlap.jobTitle}`, `Conflict: ${overlap.jobTitle}`)}</Text>}
                    </View>
                  );
                })
              )}
            </View>
          );
        })()
      ) : visible.length === 0 ? (
        <View style={s.emptyCard}>
          <SetuIcon name="clipboard-list" size={28} color={P.textMuted} />
          <Text style={s.emptyTitle}>{t('यहाँ कोई असाइनमेंट नहीं', 'No assignments in this stage', 'Koi assignment nahi')}</Text>
        </View>
      ) : (
        visible.map((a) => {
          const meta = statusMeta(a.status, isHi);
          const isBusy = busyId === a.id;
          const tada = tadaDrafts[a.id] || { amount: String(a.taDaClaimed || ''), note: '' };
          const showAll = Boolean(fullHistoryIds[a.id]);
          const timelineItems = showAll ? a.timeline : (a.timeline || []).slice(-3);
          return (
            <View key={a.id} style={s.card}>
              <View style={s.toolbarTop}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.jobTitle}>{a.jobTitle}</Text>
                  <Text style={s.meta}>{[a.clientName, a.location, a.startDate].filter(Boolean).join(' • ')}</Text>
                </View>
                <View style={[s.badge, { backgroundColor: meta.bg }]}>
                  <Text style={[s.badgeText, { color: meta.color }]}>{meta.label}</Text>
                </View>
              </View>

              <View style={s.kvRow}>
                <Text style={s.kvSmall}>{t('शुल्क', 'Fee', 'Fee')}: {fmtInr(a.assessmentFee)}</Text>
                <Text style={s.kvSmall}>TA/DA: {fmtInr(a.taDaClaimed)}</Text>
                <Text style={s.kvSmall}>{t('साक्ष्य', 'Evidence', 'Evidence')}: {a.evidence?.length || 0}</Text>
              </View>

              {a.status === 'CANCELLED' && Boolean(a.cancellationReason) && (
                <Text style={s.conflictText}>{t('कारण', 'Reason', 'Reason')}: {a.cancellationReason}</Text>
              )}

              {a.dispute?.status === 'OPEN' && (
                <View style={s.warnBox}>
                  <Text style={s.warnTitle}>{t('विवाद खुला है', 'Dispute Open', 'Dispute Open')}</Text>
                  <Text style={s.warnText}>{a.dispute.reason}</Text>
                </View>
              )}

              {a.status === 'REVISION_REQUESTED' && Boolean(a.revisionNotes) && (
                <View style={s.warnBox}>
                  <Text style={s.warnTitle}>{t('संशोधन निर्देश', 'Revision Requested', 'Revision Needed')}</Text>
                  <Text style={s.warnText}>{a.revisionNotes}</Text>
                </View>
              )}

              {a.checkIn && <Text style={s.geoText}>{t('चेक-इन', 'Check-in', 'Check-in')}: {a.checkIn.lat.toFixed(4)}, {a.checkIn.lng.toFixed(4)} • {new Date(a.checkIn.timestamp).toLocaleString()}</Text>}
              {a.checkOut && <Text style={s.geoText}>{t('चेक-आउट', 'Check-out', 'Check-out')}: {a.checkOut.lat.toFixed(4)}, {a.checkOut.lng.toFixed(4)} • {new Date(a.checkOut.timestamp).toLocaleString()}</Text>}

              {/* Cancellation Reason Inline Form */}
              {cancelOpenId === a.id && (
                <View style={s.execBox}>
                  <TextInput style={s.input} value={cancelReason} onChangeText={setCancelReason} placeholder={t('रद्द करने का कारण (न्यूनतम 5 अक्षर)', 'Cancellation reason (min 5 chars)', 'Reason (min 5 chars)')} placeholderTextColor={P.textMuted} />
                  <View style={s.actionRow}>
                    <TouchableOpacity style={s.secondaryBtn} onPress={() => setCancelOpenId(null)}><Text style={s.secondaryBtnText}>{t('छोड़ें', 'Back', 'Back')}</Text></TouchableOpacity>
                    <TouchableOpacity style={[s.dangerBtn, { flex: 1 }]} disabled={isBusy} onPress={() => void handleConfirmCancel(a)}><Text style={s.dangerBtnText}>{t('पुष्टि कर रद्द करें', 'Confirm Cancel', 'Confirm Cancel')}</Text></TouchableOpacity>
                  </View>
                </View>
              )}

              {a.status === 'ASSIGNED' && cancelOpenId !== a.id && (
                <View style={s.actionRow}>
                  <TouchableOpacity style={s.dangerBtn} disabled={isBusy} onPress={() => setCancelOpenId(a.id)}><Text style={s.dangerBtnText}>{t('अस्वीकार करें', 'Decline', 'Decline')}</Text></TouchableOpacity>
                  <TouchableOpacity style={[s.primaryBtn, { flex: 1 }]} disabled={isBusy} onPress={() => void handleTransition(a, 'ACCEPTED')}><Text style={s.primaryBtnText}>{t('स्वीकार करें', 'Accept Assignment', 'Accept')}</Text></TouchableOpacity>
                </View>
              )}

              {a.status === 'APPLIED' && cancelOpenId !== a.id && (
                <TouchableOpacity style={s.dangerBtn} disabled={isBusy} onPress={() => setCancelOpenId(a.id)}><Text style={s.dangerBtnText}>{t('आवेदन वापस लें', 'Withdraw Application', 'Withdraw')}</Text></TouchableOpacity>
              )}

              {a.status === 'ACCEPTED' && (
                <TouchableOpacity style={s.primaryBtn} disabled={isBusy} onPress={() => void handleGeoCheckIn(a)}>
                  {isBusy ? <ActivityIndicator color="#FFFFFF" size="small" /> : (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <SetuIcon name="navigation" size={16} color="#FFFFFF" />
                      <Text style={s.primaryBtnText}>{t('GPS चेक-इन और शुरू करें', 'Geo-Tagged Check-In & Start', 'GPS Check-In')}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              )}

              {(a.status === 'IN_PROGRESS' || a.status === 'REVISION_REQUESTED') && (
                <View style={s.execBox}>
                  <View style={s.actionRow}>
                    <TouchableOpacity style={s.secondaryBtn} disabled={isBusy} onPress={() => void handleUploadEvidence(a, 'PHOTO')}>
                      <SetuIcon name="camera" size={14} color={P.indigo} />
                      <Text style={s.secondaryBtnText}>{t('फोटो', 'Photo', 'Photo')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.secondaryBtn} disabled={isBusy} onPress={() => void handleUploadEvidence(a, 'REPORT')}>
                      <SetuIcon name="file-text" size={14} color={P.indigo} />
                      <Text style={s.secondaryBtnText}>{reportFiles[a.id] ? '✓ PDF' : t('PDF रिपोर्ट', 'PDF Report', 'PDF')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.secondaryBtn} disabled={isBusy} onPress={() => void handleUploadEvidence(a, 'RECEIPT')}>
                      <SetuIcon name="receipt" size={14} color={P.indigo} />
                      <Text style={s.secondaryBtnText}>{t('बिल', 'Receipt', 'Receipt')}</Text>
                    </TouchableOpacity>
                  </View>

                  <TextInput style={[s.input, s.textarea]} multiline value={reportDrafts[a.id] ?? a.reportSummary ?? ''} onChangeText={(v) => setReportDrafts((p) => ({ ...p, [a.id]: v }))} placeholder={t('रिपोर्ट सारांश (न्यूनतम 10 अक्षर)', 'Assessment report summary (min 10 chars)', 'Report summary')} placeholderTextColor={P.textMuted} />

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput style={[s.input, { width: 120 }]} keyboardType="numeric" value={tada.amount} onChangeText={(v) => setTadaDrafts((p) => ({ ...p, [a.id]: { ...tada, amount: v.replace(/\D/g, '') } }))} placeholder="TA/DA ₹" placeholderTextColor={P.textMuted} />
                    <TouchableOpacity style={[s.secondaryBtn, { flex: 1 }]} disabled={isBusy} onPress={() => void handleClaimTada(a)}>
                      <Text style={s.secondaryBtnText}>{t('TA/DA दावा', 'Submit TA/DA', 'TA/DA Claim')}</Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity style={s.primaryBtn} disabled={isBusy} onPress={() => void handleSubmitReport(a)}>
                    {isBusy ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={s.primaryBtnText}>{t('चेक-आउट व रिपोर्ट जमा करें', 'Check-Out & Submit Report', 'Submit Report')}</Text>}
                  </TouchableOpacity>
                </View>
              )}

              {/* Dispute Raise (active/submitted/completed) */}
              {['IN_PROGRESS', 'SUBMITTED', 'UNDER_REVIEW', 'REVISION_REQUESTED', 'COMPLETED'].includes(a.status) && a.dispute?.status !== 'OPEN' && (
                disputeOpenId === a.id ? (
                  <View style={s.execBox}>
                    <TextInput style={[s.input, s.textarea]} multiline value={disputeReason} onChangeText={setDisputeReason} placeholder={t('समस्या का विवरण लिखें (न्यूनतम 10 अक्षर)', 'Describe the dispute/issue (min 10 chars)', 'Issue details')} placeholderTextColor={P.textMuted} />
                    <View style={s.actionRow}>
                      <TouchableOpacity style={s.secondaryBtn} onPress={() => setDisputeOpenId(null)}><Text style={s.secondaryBtnText}>{t('रद्द', 'Cancel', 'Cancel')}</Text></TouchableOpacity>
                      <TouchableOpacity style={[s.dangerBtn, { flex: 1 }]} disabled={isBusy} onPress={() => void handleRaiseDispute(a)}><Text style={s.dangerBtnText}>{t('विवाद दर्ज करें', 'Submit Dispute', 'Submit Dispute')}</Text></TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity onPress={() => setDisputeOpenId(a.id)}>
                    <Text style={s.disputeLink}>{t('समस्या / विवाद दर्ज करें', 'Report issue / Raise dispute', 'Raise dispute')}</Text>
                  </TouchableOpacity>
                )
              )}

              {/* Expandable Full Status History */}
              {Array.isArray(a.timeline) && a.timeline.length > 0 && (
                <View style={s.timelineBox}>
                  {timelineItems.map((ev, i) => (
                    <Text key={i} style={s.timelineText}>• {ev.label} ({humanRoleActorLabel(ev.actorRole, isHi)}){ev.note ? ` — ${ev.note}` : ''} • {new Date(ev.timestamp).toLocaleDateString()}</Text>
                  ))}
                  {a.timeline.length > 3 && (
                    <TouchableOpacity onPress={() => setFullHistoryIds((p) => ({ ...p, [a.id]: !showAll }))}>
                      <Text style={s.historyToggle}>{showAll ? t('कम दिखाएँ', 'Show less', 'Less') : t(`पूरा इतिहास (${a.timeline.length})`, `Full history (${a.timeline.length})`, `History (${a.timeline.length})`)}</Text>
                    </TouchableOpacity>
                  )}
                </View>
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
    toolbarTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
    cardTitle: { fontSize: 15, fontWeight: '800', color: P.navy },
    segWrap: { flexDirection: 'row', backgroundColor: P.surfaceAlt, borderRadius: 10, padding: 3, gap: 2 },
    segBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
    segActive: { backgroundColor: P.white },
    segText: { fontSize: 12, fontWeight: '700', color: P.textMuted },
    segTextActive: { color: P.navy },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: P.border, backgroundColor: P.bg },
    chipActive: { backgroundColor: '#4F46E5', borderColor: '#4F46E5' },
    chipText: { fontSize: 12, fontWeight: '700', color: P.navy },
    chipTextActive: { color: '#FFFFFF' },
    dateTitle: { fontSize: 12, fontWeight: '800', color: P.indigo },
    jobTitle: { fontSize: 15, fontWeight: '800', color: P.navy },
    meta: { fontSize: 12, color: P.textMuted, marginTop: 2 },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    badgeText: { fontSize: 11, fontWeight: '800' },
    kvRow: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
    kvSmall: { fontSize: 12, fontWeight: '700', color: P.text },
    geoText: { fontSize: 12, color: P.info, fontWeight: '600' },
    conflictText: { fontSize: 12, fontWeight: '700', color: P.danger },
    warnBox: { backgroundColor: P.warningBg, padding: 10, borderRadius: 10, gap: 2 },
    warnTitle: { fontSize: 12, fontWeight: '800', color: P.warning },
    warnText: { fontSize: 12, color: P.text },
    execBox: { gap: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: P.border },
    actionRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    input: { backgroundColor: P.bg, borderWidth: 1, borderColor: P.border, borderRadius: 10, paddingHorizontal: 10, height: 38, fontSize: 13, color: P.text },
    textarea: { height: 74, textAlignVertical: 'top', paddingTop: 8 },
    primaryBtn: { backgroundColor: '#4F46E5', height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
    primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
    secondaryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: P.indigoSoft, borderWidth: 1, borderColor: P.indigoBorder, height: 38, borderRadius: 10, paddingHorizontal: 12 },
    secondaryBtnText: { color: P.indigo, fontSize: 12, fontWeight: '800' },
    dangerBtn: { borderWidth: 1, borderColor: P.danger, backgroundColor: P.dangerBg, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
    dangerBtnText: { color: P.danger, fontSize: 12, fontWeight: '800' },
    disputeLink: { fontSize: 12, fontWeight: '700', color: P.textMuted },
    timelineBox: { paddingTop: 8, borderTopWidth: 1, borderTopColor: P.border, gap: 3 },
    timelineText: { fontSize: 11, color: P.textMuted, lineHeight: 16 },
    historyToggle: { fontSize: 11, fontWeight: '800', color: P.indigo, marginTop: 2 },
    emptyCard: { backgroundColor: P.white, borderRadius: 14, padding: 30, borderWidth: 1, borderColor: P.border, alignItems: 'center', gap: 8 },
    emptyTitle: { fontSize: 14, fontWeight: '800', color: P.navy },
  });
}
