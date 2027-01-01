import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { ApiService } from '../../services/api';
import { SetuIcon } from '../SetuIcon';
import { showAppAlert, showAppToast } from '../../utils/appAlert';
import {
  ASSESSOR_PALETTE as P,
  AssessorAssignment,
  fmtInr,
  statusMeta,
} from '../assessor/assessorTypes';

interface AdminAssessorOpsTabProps {
  isHi: boolean;
}

export const AdminAssessorOpsTab: React.FC<AdminAssessorOpsTabProps> = ({ isHi }) => {
  const t = (hi: string, en: string) => (isHi ? hi : en);
  const [rows, setRows] = useState<AssessorAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revNotes, setRevNotes] = useState<Record<string, string>>({});
  const [payDrafts, setPayDrafts] = useState<
    Record<string, { tada: string; dedLabel: string; dedAmt: string; utr: string; note: string }>
  >({});

  const loadRows = useCallback(async () => {
    setLoading(true);
    try {
      const res = await ApiService.getAssessorAssignments();
      if (res?.success && Array.isArray(res.data)) setRows(res.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadRows();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadRows]);

  const handleTransition = async (id: string, status: string, note = '') => {
    if (status === 'REVISION_REQUESTED' && !note.trim()) {
      showAppAlert(t('टिप्पणी आवश्यक', 'Note required'), t('संशोधन का कारण लिखें।', 'Enter revision instructions.'));
      return;
    }
    setBusyId(id);
    try {
      const res = await ApiService.transitionAssessorAssignment(id, { status, note });
      if (res?.success && res.assignment) {
        setRows((prev) => prev.map((r) => (r.id === id ? res.assignment : r)));
        showAppToast(t('स्थिति अपडेट हुई', 'Status updated'), status, 'success');
      } else {
        showAppAlert(t('त्रुटि', 'Error'), res?.error || 'Transition failed');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handlePaymentVerify = async (a: AssessorAssignment, paymentStatus: string) => {
    const d = payDrafts[a.id] || { tada: String(a.taDaClaimed || a.taDaApproved || 0), dedLabel: 'TDS', dedAmt: '0', utr: a.paymentVerificationRef || '', note: '' };
    if (paymentStatus === 'VERIFIED_DISBURSED' && d.utr.trim().length < 4) {
      showAppAlert(t('UTR आवश्यक', 'UTR / Ref required'), t('सत्यापित भुगतान रेफरेंस / UTR नंबर दर्ज करें।', 'Enter verified bank / UTR reference before marking paid.'));
      return;
    }
    setBusyId(a.id);
    try {
      const deductions =
        Number(d.dedAmt) > 0 && d.dedLabel.trim()
          ? [{ label: d.dedLabel.trim(), amount: Math.round(Number(d.dedAmt)) }]
          : [];
      const res = await ApiService.verifyAssessorPaymentAdmin(a.id, {
        paymentStatus,
        paymentVerificationRef: d.utr.trim(),
        taDaApproved: Math.max(0, Number(d.tada) || 0),
        deductions,
        paymentNote: d.note.trim(),
      });
      if (res?.success && res.assignment) {
        setRows((prev) => prev.map((r) => (r.id === a.id ? res.assignment : r)));
        showAppToast(t('भुगतान स्थिति अपडेट', 'Payment updated'), paymentStatus, 'success');
      } else {
        showAppAlert(t('त्रुटि', 'Error'), res?.error || 'Payment update failed');
      }
    } finally {
      setBusyId(null);
    }
  };

  const visible = filter === 'ALL' ? rows : rows.filter((r) => r.status === filter);

  return (
    <View style={s.card}>
      <View style={s.headRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <SetuIcon name="clipboard-list" size={18} color={P.indigo} />
          <Text style={s.title}>{t('असेसर असाइनमेंट व भुगतान सत्यापन', 'Assessor Ops & Payment Verification')}</Text>
        </View>
        <TouchableOpacity style={s.refreshBtn} onPress={() => void loadRows()}>
          <SetuIcon name="refresh" size={15} color={P.navy} />
        </TouchableOpacity>
      </View>

      <View style={s.chipWrap}>
        {(['ALL', 'APPLIED', 'SHORTLISTED', 'ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'SUBMITTED', 'UNDER_REVIEW', 'REVISION_REQUESTED', 'COMPLETED'] as const).map((st) => (
          <TouchableOpacity key={st} style={[s.chip, filter === st && s.chipActive]} onPress={() => setFilter(st)}>
            <Text style={[s.chipText, filter === st && s.chipTextActive]}>
              {st === 'ALL' ? `ALL (${rows.length})` : st.replace(/_/g, ' ')}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={P.indigo} style={{ marginVertical: 20 }} />
      ) : visible.length === 0 ? (
        <Text style={s.emptyText}>{t('इस स्थिति में कोई असाइनमेंट नहीं है।', 'No assessor assignments in this status.')}</Text>
      ) : (
        visible.map((a) => {
          const meta = statusMeta(a.status, isHi);
          const payMeta = statusMeta(a.paymentStatus, isHi);
          const busy = busyId === a.id;
          const d = payDrafts[a.id] || {
            tada: String(a.taDaApproved || a.taDaClaimed || 0),
            dedLabel: 'TDS',
            dedAmt: '0',
            utr: a.paymentVerificationRef || '',
            note: '',
          };
          return (
            <View key={a.id} style={s.item}>
              <View style={s.headRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.itemTitle}>{a.jobTitle}</Text>
                  <Text style={s.meta}>{[a.assessorName, a.location, a.startDate].filter(Boolean).join(' • ')}</Text>
                </View>
                <View style={[s.badge, { backgroundColor: meta.bg }]}>
                  <Text style={[s.badgeText, { color: meta.color }]}>{meta.label}</Text>
                </View>
              </View>

              <Text style={s.meta}>
                Fee: {fmtInr(a.assessmentFee)} • TA/DA Claimed: {fmtInr(a.taDaClaimed)} • Net: {fmtInr(a.netPayable)} • Evidence: {a.evidence?.length || 0}
              </Text>
              {a.checkIn && (
                <Text style={s.geo}>GPS In: {a.checkIn.lat.toFixed(4)}, {a.checkIn.lng.toFixed(4)}</Text>
              )}
              {Boolean(a.reportSummary) && <Text style={s.report}>{a.reportSummary}</Text>}

              {/* Role-Gated Admin Lifecycle Actions */}
              <View style={s.btnRow}>
                {a.status === 'APPLIED' && (
                  <>
                    <TouchableOpacity style={s.secBtn} disabled={busy} onPress={() => void handleTransition(a.id, 'SHORTLISTED')}>
                      <Text style={s.secText}>Shortlist</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.priBtn} disabled={busy} onPress={() => void handleTransition(a.id, 'ASSIGNED')}>
                      <Text style={s.priText}>Assign</Text>
                    </TouchableOpacity>
                  </>
                )}
                {a.status === 'SHORTLISTED' && (
                  <TouchableOpacity style={s.priBtn} disabled={busy} onPress={() => void handleTransition(a.id, 'ASSIGNED')}>
                    <Text style={s.priText}>Assign</Text>
                  </TouchableOpacity>
                )}
                {a.status === 'SUBMITTED' && (
                  <>
                    <TouchableOpacity style={s.secBtn} disabled={busy} onPress={() => void handleTransition(a.id, 'UNDER_REVIEW')}>
                      <Text style={s.secText}>Start Review</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.okBtn} disabled={busy} onPress={() => void handleTransition(a.id, 'COMPLETED')}>
                      <Text style={s.priText}>Approve & Complete</Text>
                    </TouchableOpacity>
                  </>
                )}
                {a.status === 'UNDER_REVIEW' && (
                  <TouchableOpacity style={s.okBtn} disabled={busy} onPress={() => void handleTransition(a.id, 'COMPLETED')}>
                    <Text style={s.priText}>Approve & Complete</Text>
                  </TouchableOpacity>
                )}
                {!['COMPLETED', 'CANCELLED'].includes(a.status) && (
                  <TouchableOpacity style={s.badBtn} disabled={busy} onPress={() => void handleTransition(a.id, 'CANCELLED')}>
                    <Text style={s.badText}>Cancel</Text>
                  </TouchableOpacity>
                )}
              </View>

              {['SUBMITTED', 'UNDER_REVIEW'].includes(a.status) && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    style={[s.input, { flex: 1 }]}
                    value={revNotes[a.id] || ''}
                    onChangeText={(v) => setRevNotes((p) => ({ ...p, [a.id]: v }))}
                    placeholder="Revision note..."
                    placeholderTextColor={P.textMuted}
                  />
                  <TouchableOpacity
                    style={s.secBtn}
                    disabled={busy}
                    onPress={() => void handleTransition(a.id, 'REVISION_REQUESTED', revNotes[a.id] || '')}
                  >
                    <Text style={s.secText}>Request Revision</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Authorized Admin Payment Verification (NO OTP-only release!) */}
              {a.status === 'COMPLETED' && (
                <View style={s.payBox}>
                  <View style={s.headRow}>
                    <Text style={s.payTitle}>Payment Verification</Text>
                    <View style={[s.badge, { backgroundColor: payMeta.bg }]}>
                      <Text style={[s.badgeText, { color: payMeta.color }]}>{payMeta.label}</Text>
                    </View>
                  </View>
                  <View style={s.row3}>
                    <TextInput
                      style={[s.input, { flex: 1 }]}
                      keyboardType="numeric"
                      value={d.tada}
                      onChangeText={(v) => setPayDrafts((p) => ({ ...p, [a.id]: { ...d, tada: v.replace(/\D/g, '') } }))}
                      placeholder="TA/DA ₹"
                      placeholderTextColor={P.textMuted}
                    />
                    <TextInput
                      style={[s.input, { flex: 1 }]}
                      value={d.dedLabel}
                      onChangeText={(v) => setPayDrafts((p) => ({ ...p, [a.id]: { ...d, dedLabel: v } }))}
                      placeholder="Deduction"
                      placeholderTextColor={P.textMuted}
                    />
                    <TextInput
                      style={[s.input, { flex: 1 }]}
                      keyboardType="numeric"
                      value={d.dedAmt}
                      onChangeText={(v) => setPayDrafts((p) => ({ ...p, [a.id]: { ...d, dedAmt: v.replace(/\D/g, '') } }))}
                      placeholder="₹ Amt"
                      placeholderTextColor={P.textMuted}
                    />
                  </View>
                  <TextInput
                    style={s.input}
                    value={d.utr}
                    onChangeText={(v) => setPayDrafts((p) => ({ ...p, [a.id]: { ...d, utr: v } }))}
                    placeholder="Bank / UTR Reference (required for Verified Paid)"
                    placeholderTextColor={P.textMuted}
                  />
                  <View style={s.btnRow}>
                    <TouchableOpacity style={s.secBtn} disabled={busy} onPress={() => void handlePaymentVerify(a, 'APPROVED')}>
                      <Text style={s.secText}>Approve Payout</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.okBtn} disabled={busy} onPress={() => void handlePaymentVerify(a, 'VERIFIED_DISBURSED')}>
                      <Text style={s.priText}>Mark Verified & Paid</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.badBtn} disabled={busy} onPress={() => void handlePaymentVerify(a, 'ON_HOLD')}>
                      <Text style={s.badText}>Hold</Text>
                    </TouchableOpacity>
                  </View>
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
  card: { backgroundColor: P.white, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: P.border, gap: 10 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  title: { fontSize: 15, fontWeight: '800', color: P.navy },
  refreshBtn: { width: 34, height: 34, borderRadius: 8, borderWidth: 1, borderColor: P.border, alignItems: 'center', justifyContent: 'center' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: P.border, backgroundColor: P.bg },
  chipActive: { backgroundColor: P.indigo, borderColor: P.indigo },
  chipText: { fontSize: 11, fontWeight: '700', color: P.navy },
  chipTextActive: { color: P.white },
  item: { backgroundColor: P.bg, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: P.border, gap: 8 },
  itemTitle: { fontSize: 14, fontWeight: '800', color: P.navy },
  meta: { fontSize: 12, color: P.textMuted },
  geo: { fontSize: 12, color: P.info, fontWeight: '700' },
  report: { fontSize: 12, color: '#334155', backgroundColor: P.white, padding: 8, borderRadius: 8 },
  badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  priBtn: { backgroundColor: P.indigo, paddingHorizontal: 12, height: 34, borderRadius: 8, justifyContent: 'center' },
  okBtn: { backgroundColor: P.success, paddingHorizontal: 12, height: 34, borderRadius: 8, justifyContent: 'center' },
  priText: { color: P.white, fontSize: 12, fontWeight: '800' },
  secBtn: { backgroundColor: P.indigoSoft, borderWidth: 1, borderColor: P.indigoBorder, paddingHorizontal: 12, height: 34, borderRadius: 8, justifyContent: 'center' },
  secText: { color: P.indigo, fontSize: 12, fontWeight: '800' },
  badBtn: { backgroundColor: P.dangerBg, borderWidth: 1, borderColor: '#FCA5A5', paddingHorizontal: 12, height: 34, borderRadius: 8, justifyContent: 'center' },
  badText: { color: P.danger, fontSize: 12, fontWeight: '800' },
  input: { backgroundColor: P.white, borderWidth: 1, borderColor: P.border, borderRadius: 8, paddingHorizontal: 10, height: 36, fontSize: 12, color: P.text },
  payBox: { backgroundColor: P.white, borderWidth: 1, borderColor: P.indigoBorder, borderRadius: 10, padding: 10, gap: 8 },
  payTitle: { fontSize: 12, fontWeight: '800', color: P.navy },
  row3: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  emptyText: { fontSize: 12, color: P.textMuted, paddingVertical: 10 },
});
