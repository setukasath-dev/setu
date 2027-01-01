import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Language } from '../../i18n/translations';
import { SetuIcon } from '../SetuIcon';
import {
  AssessorOwnerProfile,
  AssessorPalette,
  AssessorPaymentsData,
  fmtInr,
  getAssessorPalette,
  isHiLang,
  statusMeta,
  trAssessor,
} from './assessorTypes';

interface AssessorPaymentsTabProps {
  data: AssessorPaymentsData | null;
  profile: AssessorOwnerProfile;
  loading: boolean;
  language: Language;
  isDark: boolean;
  onGoProfile: () => void;
}

export const AssessorPaymentsTab: React.FC<AssessorPaymentsTabProps> = ({
  data,
  profile,
  loading,
  language,
  isDark,
  onGoProfile,
}) => {
  const P = useMemo(() => getAssessorPalette(isDark), [isDark]);
  const s = useMemo(() => makeStyles(P), [P]);
  const isHi = isHiLang(language);
  const t = (hi: string, en: string, hg?: string) => trAssessor(language, hi, en, hg);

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
  const fp = data?.feePolicy;

  return (
    <View style={{ gap: 12 }}>
      {/* Transparent Fee Policy Card (Preserved: 0% first 30 days, then proposed 1% capped at ₹35 — scope pending!) */}
      <View style={s.policyCard}>
        <View style={s.policyHead}>
          <SetuIcon name="receipt" size={16} color={P.indigo} />
          <Text style={s.policyTitle}>{t('प्लेटफ़ॉर्म शुल्क नीति', 'Platform Fee Policy', 'Platform Fee Policy')}</Text>
          <View style={s.previewBadge}>
            <Text style={s.previewBadgeText}>{t('₹0 प्रीव्यू', '₹0 Preview', '₹0 Preview')}</Text>
          </View>
        </View>
        <Text style={s.policyText}>
          {language === 'hi'
            ? fp?.summaryHi || 'शुरुआती 30 दिन ₹0 शुल्क, उसके बाद प्रस्तावित 1% (अधिकतम ₹35)। गणना दायरा व देनदार पुष्टि हेतु लंबित है — अभी ₹0 काटा जाता है।'
            : language === 'hinglish'
            ? fp?.summaryHg || 'Pehle 30 din ₹0 fee, baad mein proposed 1% (max ₹35 cap). Exact scope & payer owner confirmation pending — abhi ₹0 kat raha hai.'
            : fp?.summaryEn || 'Zero platform fee for the first 30 days, followed by a proposed 1% capped at ₹35. Exact scope and responsible payer are pending final owner confirmation — ₹0 charged during preview.'}
        </Text>
      </View>

      {/* Bank / UPI Verification Readiness */}
      <View style={s.card}>
        <View style={s.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <SetuIcon name="wallet" size={16} color={P.indigo} />
            <Text style={s.cardTitle}>{t('बैंक / UPI स्थिति', 'Payout Method', 'Payout Method')}</Text>
          </View>
          <TouchableOpacity onPress={onGoProfile}>
            <Text style={s.linkText}>{t('प्रोफाइल देखें', 'View Profile', 'Profile dekhein')}</Text>
          </TouchableOpacity>
        </View>
        <View style={s.kpiGrid}>
          <View style={s.miniBox}>
            <Text style={s.miniLabel}>{t('बैंक खाता', 'Bank Account', 'Bank')}</Text>
            <Text style={s.miniVal}>{profile.bankMasked || t('जोड़ना बाकी', 'Not added', 'Pending')}</Text>
            {Boolean(profile.ifscCode) && <Text style={s.miniSub}>{profile.ifscCode}</Text>}
          </View>
          <View style={s.miniBox}>
            <Text style={s.miniLabel}>UPI</Text>
            <Text style={s.miniVal}>{profile.upiMasked || t('जोड़ना बाकी', 'Not added', 'Pending')}</Text>
            <Text style={s.miniSub}>{t('सत्यापन: मैनुअल', 'Verify: Authorized review', 'Manual verification')}</Text>
          </View>
        </View>
      </View>

      {/* Authorized Payment Governance Notice */}
      <View style={s.noticeCard}>
        <SetuIcon name="shield-check" size={18} color={P.info} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.noticeTitle}>{t('सत्यापित भुगतान प्रक्रिया', 'Authorized Settlement Only', 'Verified Settlement Only')}</Text>
          <Text style={s.noticeText}>
            {t(
              'भुगतान केवल OTP से जारी नहीं होते। अधिकृत एडमिन स्वीकृति और बैंक/UTR सत्यापन आवश्यक है। लाइव ऑटो-पेआउट अभी एकीकृत नहीं है।',
              'Payments are never released via OTP alone. Authorized Admin approval and UTR verification are required. Automated payout integration is pending.',
              'OTP se payment release nahi hota. Admin approval aur UTR verify zaroori hai. Auto-payout abhi pending hai.'
            )}
          </Text>
        </View>
      </View>

      <View style={s.kpiGrid}>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>{t('कुल सत्यापित आय', 'Verified Earnings', 'Verified Earnings')}</Text>
          <Text style={[s.kpiVal, { color: P.success }]}>{fmtInr(sum.totalEarned)}</Text>
        </View>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>{t('लंबित निपटान', 'Pending Settlement', 'Pending')}</Text>
          <Text style={[s.kpiVal, { color: P.warning }]}>{fmtInr(sum.pendingSettlement)}</Text>
        </View>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>{t('स्वीकृत TA/DA', 'Approved TA/DA', 'TA/DA Approved')}</Text>
          <Text style={s.kpiVal}>{fmtInr(sum.reimbursementsApproved)}</Text>
        </View>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>{t('कटौती', 'Deductions', 'Deductions')}</Text>
          <Text style={[s.kpiVal, { color: P.danger }]}>{fmtInr(sum.totalDeductions)}</Text>
        </View>
      </View>

      <View style={s.card}>
        <Text style={s.cardTitle}>{t('असाइनमेंट-वार स्टेटमेंट', 'Assignment-wise Statement', 'Payment Ledger')}</Text>
        {txns.length === 0 ? (
          <View style={s.emptyInner}>
            <SetuIcon name="receipt" size={26} color={P.textMuted} />
            <Text style={s.emptyTitle}>{t('अभी कोई भुगतान रिकॉर्ड नहीं', 'No settlement records yet', 'Koi payout record nahi')}</Text>
            <Text style={s.emptySub}>
              {t('असाइनमेंट पूरा और सत्यापित होने पर यहाँ विवरण दिखेगा।', 'Completed and reviewed assignments appear here with full fee breakdown.', 'Completed kaam yahan breakdown ke saath dikhega.')}
            </Text>
          </View>
        ) : (
          txns.map((tx) => {
            const meta = statusMeta(tx.paymentStatus, isHi);
            return (
              <View key={tx.assignmentId} style={s.txRow}>
                <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
                  <Text style={s.txTitle}>{tx.jobTitle}</Text>
                  <Text style={s.txSub}>{tx.clientName}</Text>
                  <Text style={s.txBreak}>
                    {t('शुल्क', 'Fee', 'Fee')}: {fmtInr(tx.assessmentFee)} + TA/DA: {fmtInr(tx.taDaApproved)} − {t('कटौती', 'Deductions', 'Ded')}: {fmtInr(tx.deductionsTotal)} − {t('प्लेटफ़ॉर्म शुल्क', 'Platform fee', 'Platform')}: ₹0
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

function makeStyles(P: AssessorPalette) {
  return StyleSheet.create({
    policyCard: { backgroundColor: P.indigoSoft, borderWidth: 1, borderColor: P.indigoBorder, borderRadius: 12, padding: 13, gap: 6 },
    policyHead: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    policyTitle: { flex: 1, fontSize: 13, fontWeight: '800', color: P.indigo },
    previewBadge: { backgroundColor: P.white, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1, borderColor: P.indigoBorder },
    previewBadgeText: { fontSize: 11, fontWeight: '800', color: P.indigo },
    policyText: { fontSize: 12, color: P.text, lineHeight: 17 },
    noticeCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: P.infoBg, borderWidth: 1, borderColor: P.indigoBorder, borderRadius: 12, padding: 13 },
    noticeTitle: { fontSize: 13, fontWeight: '800', color: P.info },
    noticeText: { fontSize: 12, color: P.text, lineHeight: 17 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    linkText: { fontSize: 12, fontWeight: '800', color: P.indigo },
    miniBox: { flex: 1, minWidth: 130, backgroundColor: P.bg, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: P.border },
    miniLabel: { fontSize: 11, fontWeight: '700', color: P.textMuted },
    miniVal: { fontSize: 13, fontWeight: '800', color: P.navy, marginTop: 2 },
    miniSub: { fontSize: 11, color: P.textMuted, marginTop: 1 },
    kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    kpiCard: { flex: 1, minWidth: 130, backgroundColor: P.white, borderRadius: 12, padding: 13, borderWidth: 1, borderColor: P.border },
    kpiLabel: { fontSize: 11, fontWeight: '700', color: P.textMuted },
    kpiVal: { fontSize: 19, fontWeight: '900', color: P.navy, marginTop: 3 },
    card: { backgroundColor: P.white, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: P.border, gap: 10 },
    cardTitle: { fontSize: 14, fontWeight: '800', color: P.navy },
    txRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 10, backgroundColor: P.bg, borderWidth: 1, borderColor: P.border },
    txTitle: { fontSize: 13, fontWeight: '800', color: P.navy },
    txSub: { fontSize: 12, color: P.textMuted },
    txBreak: { fontSize: 12, color: P.text, marginTop: 2 },
    refText: { fontSize: 11, color: P.success, fontWeight: '700' },
    netText: { fontSize: 15, fontWeight: '900', color: P.navy },
    badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
    badgeText: { fontSize: 11, fontWeight: '700' },
    emptyCard: { backgroundColor: P.white, borderRadius: 14, padding: 32, borderWidth: 1, borderColor: P.border, alignItems: 'center' },
    emptyInner: { paddingVertical: 20, alignItems: 'center', gap: 6 },
    emptyTitle: { fontSize: 14, fontWeight: '800', color: P.navy },
    emptySub: { fontSize: 12, color: P.textMuted, textAlign: 'center', maxWidth: 320 },
  });
}
