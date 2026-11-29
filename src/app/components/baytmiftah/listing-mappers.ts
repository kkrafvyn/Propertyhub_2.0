import { getPropertyImageGallery } from "../../../lib/property-media";
import { formatMoneyMajor } from "../../../lib/currency-format";
import { buildPropertyComplianceSnapshot } from "../../../lib/property-country-context.service";
import { GHANA_CITY_COORDS } from "../../../lib/ghana-regions";
import { getAvailabilityConfirmation } from "../../../lib/consumer-discovery";
import { normalizeMatterportTourUrl } from "../../../lib/virtual-tour";
import { getRoomTourScenes } from "../../../lib/room-tour";

export interface MarketplaceListingCard {
  id: string;
  title: string;
  location: string;
  priceLabel: string;
  listingType: "rent" | "sale" | "lease" | "stay";
  bedrooms?: number;
  rating: string | null;
  photos: string[];
  featured?: boolean;
  verified?: boolean;
  type?: string;
  marketLabel?: string;
  currency?: string;
  availabilityConfirmedAt?: string | null;
  tourUrl?: string | null;
  hasRoomTour?: boolean;
}

export interface MapListing extends MarketplaceListingCard {
  lat?: number | null;
  lng?: number | null;
  distanceLabel?: string;
}

const CITY_COORDS: Record<string, [number, number]> = {
  ...GHANA_CITY_COORDS,
  accra: [5.6037, -0.187],
  tema: [5.6698, -0.0167],
  kumasi: [6.6885, -1.6244],
  takoradi: [4.8845, -1.7554],
  cape: [5.1053, -1.2466],
  tamale: [9.4034, -0.8424],
  lagos: [6.5244, 3.3792],
  abuja: [9.0765, 7.3986],
  nairobi: [-1.2921, 36.8219],
};

function hashJitter(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash + id.charCodeAt(i) * (i + 1)) % 1000;
  return [(hash % 100) / 5000 - 0.01, ((hash / 100) % 100) / 5000 - 0.01] as const;
}

function formatPriceLabel(listing: {
  price?: number | null;
  currency?: string | null;
  listing_type?: string | null;
}) {
  const price = Number(listing.price) || 0;
  const currency = listing.currency || "GHS";
  const suffix =
    listing.listing_type === "rental"
      ? "/mo"
      : listing.listing_type === "short_stay"
        ? "/night"
        : "";
  return `${formatMoneyMajor(price, currency)}${suffix}`;
}

export function mapListingToCard(listing: any): MarketplaceListingCard {
  const property = listing.property || {};
  const location =
    [property.neighborhood, property.city, property.region].filter(Boolean).join(", ") ||
    property.address ||
    "Ghana";

  const listingType =
    listing.listing_type === "sale"
      ? "sale"
      : listing.listing_type === "lease"
        ? "lease"
        : listing.listing_type === "short_stay"
          ? "stay"
          : "rent";

  const compliance = buildPropertyComplianceSnapshot({
    country: property.country,
    region: property.region,
    city: property.city,
    subdivision_code: property.subdivision_code,
    currency: listing.currency,
  });

  return {
    id: listing.id,
    title: property.address || "Property",
    location,
    priceLabel: formatPriceLabel(listing),
    listingType,
    marketLabel: compliance.subdivisionLabel || compliance.context.pack.label,
    currency: listing.currency || compliance.context.currency,
    bedrooms: property.bedrooms ?? undefined,
    rating: Number.isFinite(Number(listing.rating_avg)) && Number(listing.rating_count) > 0
      ? Number(listing.rating_avg).toFixed(1)
      : null,
    photos: getPropertyImageGallery(property),
    featured: (listing.quality_score || 0) >= 75,
    verified: listing.organization?.verified,
    type: property.category,
    availabilityConfirmedAt: getAvailabilityConfirmation(listing),
    tourUrl: normalizeMatterportTourUrl(property.virtual_tour_url),
    hasRoomTour: getRoomTourScenes(property).length>0,
  };
}

export function mapListingToMapListing(listing: any): MapListing {
  const card = mapListingToCard(listing);
  const property = listing.property || {};
  const latitude = Number(property.latitude);
  const longitude = Number(property.longitude);

  if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    return {
      ...card,
      lat: latitude,
      lng: longitude,
    };
  }

  const cityKey = String(property.city || "accra")
    .toLowerCase()
    .split(",")[0]
    .trim();
  const base = CITY_COORDS[cityKey] || CITY_COORDS.accra;
  const [dLat, dLng] = hashJitter(listing.id);

  return {
    ...card,
    lat: base[0] + dLat,
    lng: base[1] + dLng,
  };
}
