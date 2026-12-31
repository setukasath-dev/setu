export interface OfficialSetuCompanyMeta {
  readonly userId: string;
  readonly name: string;
  readonly companyName: string;
  readonly role: 'ADMIN';
  readonly verified: true;
}

export const OFFICIAL_SETU_COMPANY: OfficialSetuCompanyMeta;
export function doesJobMatchPartnerTags(
  job: Record<string, any> | null | undefined,
  partner: Record<string, any> | null | undefined,
  partnerRole?: 'CONTRACTOR' | 'VENDOR' | string
): boolean;
