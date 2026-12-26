export interface NormalizedMobileResult {
  ok: boolean;
  mobile: string;
  masked: string;
  error: string;
}

export function normalizeId(val: unknown): string;
export function normalizeIndianMobile(raw: unknown): NormalizedMobileResult;
export function getVerifiedSmsPhone(user: Record<string, any> | null | undefined): string;
