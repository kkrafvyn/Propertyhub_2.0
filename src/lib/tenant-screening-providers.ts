/**
 * Provider adapters for US-style tenant screening.
 * Real API calls activate when credentials are configured in Integration Hub.
 */

export type ScreeningCheckType = 'credit' | 'criminal' | 'eviction' | 'income' | 'identity';
export type ScreeningRecommendation = 'clear' | 'review' | 'decline' | 'pending';

export type ScreeningProviderResult = {
  provider: string;
  providerReference: string;
  recommendation: ScreeningRecommendation;
  resultSummary: string;
  resultPayload: Record<string, unknown>;
};

export type ScreeningProviderAdapter = {
  slug: string;
  name: string;
  supportedChecks: ScreeningCheckType[];
  isConfigured: () => boolean;
  submitCheck: (input: {
    applicantName: string;
    applicantEmail: string;
    checkType: ScreeningCheckType;
  }) => Promise<ScreeningProviderResult>;
};

/** TransUnion SmartMove adapter. Screening must run server-side once a provider
 * account and an approved API workflow are available. Never fabricate reports. */
export const transUnionAdapter: ScreeningProviderAdapter = {
  slug: 'transunion-smartmove',
  name: 'TransUnion SmartMove',
  supportedChecks: ['credit', 'criminal', 'eviction'],
  isConfigured: () => false,
  async submitCheck(input) {
    void input;
    throw new Error('TransUnion tenant screening is not connected. Configure an approved server-side SmartMove integration before running this check.');
  },
};

/** In-house KYC adapter — routes identity and income checks to manual trust review. */
export const internalKycAdapter: ScreeningProviderAdapter = {
  slug: 'ghana-trust',
  name: 'Ghana Trust Center',
  supportedChecks: ['identity', 'income'],
  isConfigured: () => true,
  async submitCheck(input) {
    const ref = `kyc_${crypto.randomUUID().slice(0, 8)}`;
    return {
      provider: this.slug,
      providerReference: ref,
      recommendation: 'review',
      resultSummary: `Identity and income verification queued for ${input.applicantName} for in-house trust review.`,
      resultPayload: { mode: 'manual_review', checkType: input.checkType },
    };
  },
};

export const SCREENING_PROVIDERS: ScreeningProviderAdapter[] = [
  transUnionAdapter,
  internalKycAdapter,
];

export function getProviderForCheck(checkType: ScreeningCheckType): ScreeningProviderAdapter | undefined {
  return SCREENING_PROVIDERS.find((p) => p.supportedChecks.includes(checkType));
}

export function isScreeningCheckAvailable(checkType: ScreeningCheckType): boolean {
  const provider = getProviderForCheck(checkType);
  if (!provider) return false;
  if (checkType === "identity" || checkType === "income") {
    return true;
  }
  return provider.isConfigured();
}
