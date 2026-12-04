import { Link } from "react-router";
import { ChevronLeft, ChevronRight, Heart, Star, ShieldCheck, MapPin, BedDouble, Building2, GitCompareArrows, Check } from "lucide-react";
import type { MarketplaceListingCard } from "./listing-mappers";
import { getListingPhotos, useListingPhotoCarousel } from "./useListingPhotoCarousel";

const listingTypeLabels: Record<MarketplaceListingCard["listingType"], string> = {
  rent: "For rent",
  sale: "For sale",
  lease: "For lease",
  stay: "Short stay",
};

interface ListingCardProps {
  listing: MarketplaceListingCard;
  saved?: boolean;
  compared?: boolean;
  onToggleSave?: (id: string) => void;
  onToggleCompare?: (id: string) => void;
  compact?: boolean;
  onOpen?: (id: string) => void;
}

export function ListingCard({
  listing,
  saved,
  compared,
  onToggleSave,
  onToggleCompare,
  compact = false,
  onOpen,
}: ListingCardProps) {
  const photos = getListingPhotos(listing);
  const [photoIndex, setPhotoIndex] = useListingPhotoCarousel(photos);

  const widthClass = compact
    ? "w-[min(100%,320px)] shrink-0 sm:w-[300px] lg:w-[320px]"
    : "w-full";

  const listingTypeLabel = listingTypeLabels[listing.listingType];
  const hasBedrooms = (listing.bedrooms ?? 0) > 0;

  return (
    <article className={`marketplace-property-card marketplace-search-card group ${widthClass}`}>
      <div className="marketplace-listing-photo">
        {photos.map((src, i) => (
          <img
            key={`${src}-${i}`}
            src={src}
            alt=""
            aria-hidden="true"
            loading={i === 0 ? "lazy" : undefined}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${i === photoIndex ? "opacity-100" : "opacity-0"}`}
          />
        ))}
        <div className="marketplace-listing-shade" aria-hidden="true" />
        <span className="marketplace-listing-type">{listingTypeLabel}</span>
        {onToggleSave && (
          <button
            type="button"
            onClick={() => onToggleSave(listing.id)}
            className={`marketplace-listing-save ${saved ? "is-saved" : ""}`}
            aria-pressed={Boolean(saved)}
            aria-label={saved ? "Remove from saved" : "Save property"}
          >
            <Heart className={`h-5 w-5 ${saved ? "fill-current" : ""}`} aria-hidden="true" />
          </button>
        )}
        {listing.verified && (
          <span className="marketplace-listing-verified">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Verified property
          </span>
        )}
        {photos.length > 1 && (
          <>
            <button type="button" onClick={() => setPhotoIndex((i) => (i + photos.length - 1) % photos.length)}
              className="marketplace-listing-photo-control is-previous" aria-label="Previous photo">
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => setPhotoIndex((i) => (i + 1) % photos.length)}
              className="marketplace-listing-photo-control is-next" aria-label="Next photo">
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="marketplace-listing-photo-count" aria-label={`Photo ${photoIndex + 1} of ${photos.length}`}>
              {photoIndex + 1} / {photos.length}
            </span>
          </>
        )}
      </div>
      <div className="marketplace-property-info">
        <Link to={`/property/${listing.id}`} onClick={onOpen ? (event) => { event.preventDefault(); onOpen(listing.id); } : undefined} className="marketplace-listing-link">
          <p className="marketplace-property-price">{listing.priceLabel}</p>
          <h3 className="marketplace-listing-title">{listing.title}</h3>
          {listing.location && <p className="marketplace-listing-location"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{listing.location}</p>}
          {(hasBedrooms || listing.type) && (
            <div className="marketplace-listing-features">
              {hasBedrooms && <span><BedDouble className="h-4 w-4" aria-hidden="true" />{listing.bedrooms} {listing.bedrooms === 1 ? "bed" : "beds"}</span>}
              {listing.type && <span><Building2 className="h-4 w-4" aria-hidden="true" />{listing.type.replaceAll("_", " ")}</span>}
            </div>
          )}
        </Link>
        {(listing.featured || listing.rating || listing.marketLabel || (onToggleCompare && !compact)) && (
          <div className="marketplace-listing-footer">
            <div className="marketplace-listing-context">
              {listing.rating ? <span className="marketplace-listing-rating"><Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />{listing.rating}</span>
                : listing.featured ? <span>Featured</span> : listing.marketLabel ? <span>{listing.marketLabel}</span> : null}
            </div>
            {onToggleCompare && !compact && (
              <button type="button" onClick={() => onToggleCompare(listing.id)}
                className={`marketplace-listing-compare ${compared ? "is-compared" : ""}`} aria-pressed={Boolean(compared)}>
                {compared ? <Check className="h-4 w-4" aria-hidden="true" /> : <GitCompareArrows className="h-4 w-4" aria-hidden="true" />}
                {compared ? "Added" : "Compare"}
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

export function ListingCardSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`marketplace-property-card marketplace-search-card animate-pulse ${compact ? "w-[min(100%,320px)] shrink-0 sm:w-[300px] lg:w-[320px]" : "w-full"}`}
    >
      <div className="marketplace-listing-photo bg-surface-subtle" />
      <div className="marketplace-property-info space-y-3">
        <div className="h-4 w-3/4 rounded bg-surface-subtle" />
        <div className="h-3 w-1/2 rounded bg-surface-subtle" />
        <div className="h-4 w-1/3 rounded bg-surface-subtle" />
      </div>
    </div>
  );
}
