import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { SetuIcon } from '../SetuIcon';
import {
  ASSESSOR_PALETTE as P,
  AssessorPaymentsData,
  fmtInr,
  statusMeta,
} from './assessorTypes';

interface AssessorPaymentsTabProps {
  data: AssessorPaymentsData | null;
  loading: boolean;
  isHi: boolean;
}

export const AssessorPaymentsTab: React.FC<AssessorPaymentsTabProps> = ({ data, loading, isHi }) => {
  const t = (hi: string, en: string) => (isHi ? hi : en);

  if (loading) {
    return (
      <View style={s.emptyCard}>
        <ActivityIndicator color={P.indigo} size="large" />
      </View>
    );
  }

  const sum = data?.summary || {
    totalEarned: 0,
    pendingSettlement: 0,
    reimbursementsClaimed: 0,
    reimbursementsApproved: 0,
    totalDeductions: 0,
  };
  const txns = data?.transactions || [];

  return (
    <View style={{ gap: 12 }}>
      {/* Honest Payment Governance Notice (NO simulated escrow/wallet or OTP-only release) */}
      <View style={s.noticeCard}>
        <SetuIcon name="shield-check" size={18} color={P.info} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.noticeTitle}>{t('सत्यापित भुगतान प्रक्रिया', 'Authorized Settlement Verification')}</Text>
          <Text style={s.noticeText}>
            {t(
              'भुगतान केवल OTP से जारी नहीं होते। अधिकृत एडमिन स्वीकृति और बैंक/UTR सत्यापन आवश्यक है। लाइव गेटवे पेआउट एकीकरण लंबित है।',
              'Payments are never released via OTP alone. Authorized Admin approval and bank/UTR verification are required. Automated payout integration is pending.'
            )}
          </Text>
        </View>
      </View>

      <View style={s.kpiGrid}>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>{t('कुल सत्यापित आय', 'Verified Earnings')}</Text>
          <Text style={[s.kpiVal, { color: P.success }]}>{fmtInr(sum.totalEarned)}</Text>
        </View>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>{t('लंबित निपटान', 'Pending Settlement')}</Text>
          <Text style={[s.kpiVal, { color: P.warning }]}>{fmtInr(sum.pendingSettlement)}</Text>
        </View>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>{t('स्वीकृत TA/DA', 'Approved TA/DA')}</Text>
          <Text style={s.kpiVal}>{fmtInr(sum.reimbursementsApproved)}</Text>
        </View>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>{t('कटौती', 'Deductions')}</Text>
          <Text style={[s.kpiVal, { color: P.danger }]}>{fmtInr(sum.totalDeductions)}</Text>
        </View>
      </View>

      <View style={s.card}>
        <Text style={s.cardTitle}>{t('असाइनमेंट-वार लेनदेन इतिहास', 'Assignment-wise Ledger')}</Text>
        {txns.length === 0 ? (
          <View style={s.emptyInner}>
            <SetuIcon name="receipt" size={26} color={P.textMuted} />
            <Text style={s.emptyTitle}>{t('अभी कोई भुगतान रिकॉर्ड नहीं', 'No settlement records yet')}</Text>
            <Text style={s.emptySub}>
              {t('असाइनमेंट पूरा और सत्यापित होने पर यहाँ विवरण दिखेगा।', 'Completed and reviewed assignments appear here with full fee breakdown.')}
            </Text>
          </View>
        ) : (
          txns.map((tx) => {
            const meta = statusMeta(tx.paymentStatus, isHi);
            return (
              <View key={tx.assignmentId} style={s.txRow}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.txTitle}>{tx.jobTitle}</Text>
                  <Text style={s.txSub}>{tx.clientName}</Text>
                  <Text style={s.txBreak}>
                    {t('शुल्क', 'Fee')}: {fmtInr(tx.assessmentFee)} • TA/DA: {fmtInr(tx.taDaApproved)} • {t('कटौती', 'Deductions')}: {fmtInr(tx.deductionsTotal)}
                  </Text>
                  {Boolean(tx.paymentVerificationRef) && (
                    <Text style={s.refText}>UTR / Ref: {tx.paymentVerificationRef}</Text>
                  )}
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={s.netText}>{fmtInr(tx.netPayable)}</Text>
                  <View style={[s.badge, { backgroundColor: meta.bg }]}>
                    <Text style={[s.badgeText, { color: meta.color }]}>{meta.label}</Text>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </View>
    </View>
  );
};

const s = StyleSheet.create({
  noticeCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: P.infoBg, borderWidth: 1, borderColor: '#BFDBFE', borderRadius: 12, padding: 13 },
  noticeTitle: { fontSize: 13, fontWeight: '800', color: P.info },
  noticeText: { fontSize: 12, color: '#1E3A8A', lineHeight: 17 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { flex: 1, minWidth: 140, backgroundColor: P.white, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: P.border },
  kpiLabel: { fontSize: 12, fontWeight: '700', color: P.textMuted },
  kpiVal: { fontSize: 20, fontWeight: '900', color: P.navy, marginTop: 4 },
  card: { backgroundColor: P.white, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: P.border, gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: P.navy },
  txRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 10, backgroundColor: P.bg, borderWidth: 1, borderColor: P.border },
  txTitle: { fontSize: 13, fontWeight: '800', color: P.navy },
  txSub: { fontSize: 12, color: P.textMuted },
  txBreak: { fontSize: 12, color: '#334155', marginTop: 2 },
  refText: { fontSize: 11, color: P.success, fontWeight: '700' },
  netText: { fontSize: 15, fontWeight: '900', color: P.navy },
  badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  emptyCard: { backgroundColor: P.white, borderRadius: 14, padding: 32, borderWidth: 1, borderColor: P.border, alignItems: 'center' },
  emptyInner: { paddingVertical: 24, alignItems: 'center', gap: 6 },
  emptyTitle: { fontSize: 14, fontWeight: '800', color: P.navy },
  emptySub: { fontSize: 12, color: P.textMuted, textAlign: 'center', maxWidth: 320 },
});
