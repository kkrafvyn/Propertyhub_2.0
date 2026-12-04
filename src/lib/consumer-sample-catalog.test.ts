import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { supabase } from './supabase';
import { listingService } from './listing.service';
import { CONSUMER_SAMPLE_LISTINGS, isConsumerSampleCatalogEnabled } from './consumer-sample-catalog';

beforeEach(() => {
  vi.stubEnv('VITE_MOBILE_APP', 'consumer');
  vi.stubEnv('VITE_CONSUMER_SAMPLE_CATALOG', 'true');
  vi.spyOn(supabase, 'from').mockImplementation(() => { throw new Error('Backend access'); });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe('local Consumer sample catalogue', () => {
  it('provides three listings for each browsing mode without accessing the backend', async () => {
    for (const listingType of ['rental', 'sale', 'lease', 'short_stay']) {
      const result = await listingService.searchListingsWithCount({ listingType });
      expect(result.total).toBe(3);
      expect(result.results).toHaveLength(3);
      expect(result.results.every(row => row.listing_type === listingType)).toBe(true);
    }
    expect(supabase.from).not.toHaveBeenCalled();
  });
  it('applies real search filters, sorting and pagination to sample homes', async () => {
    const result = await listingService.searchListingsWithCount({ listingType: 'rental', location: 'Accra', bedrooms: 2, amenities: ['parking'], sort: 'price_desc' }, 1, 0);
    expect(result.total).toBe(2);
    expect(result.results[0].price).toBe(9000);
    const next = await listingService.searchListingsWithCount({ listingType: 'rental', location: 'Accra', bedrooms: 2, amenities: ['parking'], sort: 'price_desc' }, 1, 1);
    expect(next.results[0].price).toBe(5500);
    const budget = await listingService.searchListingsWithCount({ listingType: 'rental', priceMax: 6000, amenities: ['furnished'] });
    expect(budget.total).toBe(2);
  });
  it('opens sample details locally and never invents verified properties', async () => {
    const listing = await listingService.getListingById('sample-home-1');
    expect(listing.property.media).toHaveLength(2);
    expect(listing.property.description).toContain('Fictional');
    expect((await listingService.searchListingsWithCount({ verifiedOnly: true })).total).toBe(0);
    expect(CONSUMER_SAMPLE_LISTINGS.every(row => row.visibility === 'private' && !row.organization.verified)).toBe(true);
    await expect(listingService.getListingById('unknown')).rejects.toThrow('Sample property not found');
    expect(supabase.from).not.toHaveBeenCalled();
  });
  it('requires explicit Consumer demo build flags and otherwise uses the real backend', async () => {
    vi.stubEnv('VITE_CONSUMER_SAMPLE_CATALOG', 'false');
    expect(isConsumerSampleCatalogEnabled()).toBe(false);
    await expect(listingService.searchListingsWithCount({})).rejects.toThrow('Backend access');
    vi.stubEnv('VITE_CONSUMER_SAMPLE_CATALOG', 'true');
    vi.stubEnv('VITE_MOBILE_APP', 'business');
    expect(isConsumerSampleCatalogEnabled()).toBe(false);
  });
});
