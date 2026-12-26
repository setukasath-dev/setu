export interface SetuFeePolicy {
  readonly version: string;
  readonly policyConfirmed: boolean;
  readonly introFreeDays: number;
  readonly summaryHi: string;
  readonly summaryEn: string;
  readonly summaryHg: string;
  readonly shortTagHi: string;
  readonly shortTagEn: string;
  readonly shortTagHg: string;
  readonly paidConsentNoticeHi: string;
  readonly paidConsentNoticeEn: string;
}

export const SETU_FEE_POLICY: SetuFeePolicy;
