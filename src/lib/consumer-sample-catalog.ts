import type { Database } from './database.types';

/** Explicitly enabled for a local Consumer demonstration build, never a backend seed. */
export function isConsumerSampleCatalogEnabled() {
  return import.meta.env.VITE_MOBILE_APP === 'consumer'
    && import.meta.env.VITE_CONSUMER_SAMPLE_CATALOG === 'true';
}

export function isConsumerDemoEntryEnabled() {
  return isConsumerSampleCatalogEnabled() && import.meta.env.VITE_CONSUMER_DEMO_ENTRY === 'true';
}

type SampleListing = Database['public']['Tables']['listings']['Row'] & {
  property: Database['public']['Tables']['properties']['Row'] & {
    media: Database['public']['Tables']['property_media']['Row'][];
  };
  organization: Database['public']['Tables']['organizations']['Row'];
};

const homes = [
  ['rental', 'East Legon Garden Apartment', 'East Legon', 'Accra', 'Greater Accra', 'apartment', 5500, 2, 2, 'interior'],
  ['rental', 'Cantonments Courtyard Home', 'Cantonments', 'Accra', 'Greater Accra', 'house', 9000, 3, 3, 'residences'],
  ['rental', 'Asokwa City Apartment', 'Asokwa', 'Kumasi', 'Ashanti', 'apartment', 2800, 1, 1, 'architecture'],
  ['sale', 'Airport Hills Family Residence', 'Airport Hills', 'Accra', 'Greater Accra', 'house', 2800000, 4, 4, 'community'],
  ['sale', 'Tema Parkside Apartment', 'Community 25', 'Tema', 'Greater Accra', 'apartment', 950000, 2, 2, 'residences'],
  ['sale', 'Kumasi Residential Plot', 'Abuakwa', 'Kumasi', 'Ashanti', 'land', 320000, 0, 0, 'architecture'],
  ['lease', 'Osu Creative Office', 'Osu', 'Accra', 'Greater Accra', 'office', 48000, 0, 2, 'interior'],
  ['lease', 'Tema Business Space', 'Community 1', 'Tema', 'Greater Accra', 'commercial', 72000, 0, 2, 'architecture'],
  ['lease', 'Takoradi Garden Residence', 'Airport Ridge', 'Takoradi', 'Western', 'house', 96000, 3, 3, 'community'],
  ['short_stay', 'Labone Weekend Retreat', 'Labone', 'Accra', 'Greater Accra', 'apartment', 850, 1, 1, 'interior'],
  ['short_stay', 'East Legon Poolside Stay', 'East Legon', 'Accra', 'Greater Accra', 'house', 1800, 3, 3, 'community'],
  ['short_stay', 'Kumasi City Hideaway', 'Nhyiaeso', 'Kumasi', 'Ashanti', 'apartment', 650, 2, 2, 'residences'],
] as const;

// The complete DB-shaped rows are used only by the read-only local catalogue adapter.
// Non-UUID identifiers deliberately cannot be mistaken for published database records.
export const CONSUMER_SAMPLE_LISTINGS = homes.map(([listing_type, title, neighborhood, city, region, category, price, bedrooms, bathrooms, photo], index) => ({
  id: `sample-home-${index + 1}`,
  property_id: `sample-property-${index + 1}`,
  organization_id: null,
  listing_type,
  price,
  currency: 'GHS',
  status: 'listed',
  visibility: 'private',
  featured: index % 3 === 0,
  quality_score: index % 3 === 0 ? 80 : 65,
  published_at: new Date(Date.UTC(2026, 10, 18 - index)).toISOString(),
  created_at: new Date(Date.UTC(2026, 10, 18 - index)).toISOString(),
  title,
  description: 'Fictional sample home for exploring BaytMiftah. Photos are illustrative; this property cannot be booked, purchased, or contacted.',
  property: {
    id: `sample-property-${index + 1}`,
    name: title,
    address: title,
    neighborhood, city, region, country: 'Ghana', subdivision_code: region === 'Ashanti' ? 'GH-AH' : region === 'Western' ? 'GH-WP' : 'GH-AA',
    category, bedrooms, bathrooms,
    square_meters: category === 'land' ? 650 : 80 + index * 12,
    description: 'Fictional sample home for exploring BaytMiftah. Photos are illustrative. No real property is advertised and no transaction is available.',
    amenities: index % 2 === 0 ? ['parking', 'furnished', 'pets allowed'] : ['parking'],
    latitude: city === 'Kumasi' ? 6.6885 : city === 'Takoradi' ? 4.8845 : city === 'Tema' ? 5.6698 : 5.6037,
    longitude: city === 'Kumasi' ? -1.6244 : city === 'Takoradi' ? -1.7554 : city === 'Tema' ? -0.0167 : -0.187,
    media: [photo, photo === 'interior' ? 'residences' : 'interior'].map((name, n) => ({
      id: `sample-media-${index}-${n}`, public_url: `${import.meta.env.BASE_URL}marketing/hero/${name}-1280.webp`,
      alt_text: 'Illustrative sample property photo', is_primary: n === 0, sort_order: n,
    })),
  },
  organization: { name: 'BaytMiftah sample catalogue', slug: 'local-samples', verified: false, logo_url: null, email: null, phone: null },
})) as unknown as SampleListing[];
