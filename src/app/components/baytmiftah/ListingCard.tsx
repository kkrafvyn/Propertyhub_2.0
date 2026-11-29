import { useState } from "react";
import { Link } from "react-router";
import { BedDouble, Check, ChevronLeft, ChevronRight, Heart, ImageOff, MapPin, ShieldCheck, Star } from "lucide-react";
import type { MarketplaceListingCard } from "./listing-mappers";
import { getListingPhotos, useListingPhotoCarousel } from "./useListingPhotoCarousel";
import { normalizeMatterportTourUrl } from "../../../lib/virtual-tour";

const listingTypeLabels: Record<MarketplaceListingCard["listingType"], string> = {
  rent: "For rent", sale: "For sale", lease: "For lease", stay: "Short stay",
};
interface ListingCardProps {
  listing: MarketplaceListingCard;
  saved?: boolean;
  compared?: boolean;
  onToggleSave?: (id: string) => void;
  onToggleCompare?: (id: string) => void;
  compact?: boolean;
}
const compactWidth = "w-[min(100%,320px)] shrink-0 sm:w-[300px] lg:w-[320px]";

export function ListingCard({ listing, saved = false, compared = false, onToggleSave, onToggleCompare, compact = false }: ListingCardProps) {
  const photos = getListingPhotos(listing);
  const [photoIndex, setPhotoIndex] = useListingPhotoCarousel(photos, undefined, false);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const photo = photos[photoIndex];
  const href = `/property/${listing.id}`;
  const typeLabel = listingTypeLabels[listing.listingType];
  const hasTour = Boolean(normalizeMatterportTourUrl(listing.tourUrl));
  const recurringPrice = /^(.*?)(\/mo|\/night)$/.exec(listing.priceLabel);
  const confirmationTime = Date.parse(listing.availabilityConfirmedAt || "");
  const confirmed = Number.isFinite(confirmationTime) && confirmationTime <= Date.now();
  const confirmationStale = confirmed && Date.now() - confirmationTime > 30 * 86400000;
  return <article className={`marketplace-property-card group ${compact ? compactWidth : "w-full"}`} aria-label={listing.title}>
    <div className="listing-card-media relative aspect-[4/3] overflow-hidden bg-surface-subtle">
      <Link to={href} className="listing-photo-link absolute inset-0" aria-label={`View ${listing.title}`} tabIndex={-1}>
        {photo && failedPhoto !== photo ? <img key={photo} src={photo} alt={listing.title} loading="lazy" decoding="async" className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.025]" onError={() => setFailedPhoto(photo)} /> : <div className="flex h-full flex-col items-center justify-center gap-2 text-ink-secondary"><ImageOff className="h-7 w-7" aria-hidden="true" /><span className="text-xs">Photo unavailable</span></div>}
      </Link>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/35 to-transparent" />
      <span className="absolute left-3 top-3 rounded-full border border-surface-border bg-card px-3 py-1.5 text-xs font-semibold text-ink">{typeLabel}</span>
      {onToggleSave && <button type="button" onClick={() => onToggleSave(listing.id)} aria-label={`${saved ? "Remove from saved" : "Save property"}: ${listing.title}`} aria-pressed={saved} className={`listing-photo-control absolute right-3 top-2 flex h-11 w-11 items-center justify-center rounded-full border shadow-sm ${saved ? "border-primary bg-card text-primary" : "border-white/30 bg-black/45 text-white hover:bg-black/65"}`}><Heart className={`h-5 w-5 ${saved ? "fill-current" : ""}`} aria-hidden="true" /></button>}
      {photos.length > 1 && <>
        <button type="button" aria-label={`Previous photo: ${listing.title}`} onClick={() => setPhotoIndex(i => (i + photos.length - 1) % photos.length)} className="listing-photo-control absolute left-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/50 text-white"><ChevronLeft className="h-5 w-5" aria-hidden="true" /></button>
        <button type="button" aria-label={`Next photo: ${listing.title}`} onClick={() => setPhotoIndex(i => (i + 1) % photos.length)} className="listing-photo-control absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/50 text-white"><ChevronRight className="h-5 w-5" aria-hidden="true" /></button>
        <span className="absolute bottom-3 right-3 rounded-full bg-black/65 px-2.5 py-1 text-xs tabular-nums text-white" aria-live="polite" aria-atomic="true">Photo {photoIndex + 1} of {photos.length}</span>
      </>}
    </div>
    <div className="marketplace-property-info flex flex-1 flex-col gap-3">
      {hasTour && <Link to={`${href}#property-3d-tour`} className="inline-flex min-h-11 w-fit items-center gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 text-xs font-semibold text-primary hover:bg-primary/10">Explore 3D tour <span aria-hidden="true">↗</span></Link>}
      {listing.hasRoomTour && <Link to={`${href}#property-room-tour`} className="inline-flex min-h-11 w-fit items-center gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 text-xs font-semibold text-primary hover:bg-primary/10">Room walkthrough <span aria-hidden="true">↗</span></Link>}
      <div className="flex items-start justify-between gap-3">
        <p className="marketplace-property-price min-w-0 break-words">{recurringPrice ? <>{recurringPrice[1]}<span className="ml-1 text-sm font-normal tracking-normal text-ink-secondary">/ {recurringPrice[2] === "/mo" ? "month" : "night"}</span></> : listing.priceLabel}</p>
        {listing.rating && <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-ink" aria-label={`Rated ${listing.rating} out of 5`}><Star className="h-3.5 w-3.5 fill-current text-brand-gold" aria-hidden="true" />{listing.rating}</span>}
      </div>
      <div className="space-y-1.5">
        <h3 className="font-semibold leading-snug text-ink"><Link to={href} className="listing-title-link line-clamp-2 hover:text-primary">{listing.title}</Link></h3>
        {listing.location && <p className="flex items-start gap-1.5 text-sm leading-relaxed text-ink-secondary"><MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span>{listing.location}</span></p>}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary">
        {listing.bedrooms != null ? <span className="inline-flex items-center gap-1.5"><BedDouble className="h-4 w-4" aria-hidden="true" />{listing.bedrooms === 0 ? "Studio" : `${listing.bedrooms} ${listing.bedrooms === 1 ? "bedroom" : "bedrooms"}`}</span> : listing.type ? <span>{listing.type}</span> : null}
        {listing.marketLabel && <span>{listing.marketLabel}</span>}
      </div>
      <p className={`text-xs ${confirmationStale ? "text-amber-700 dark:text-amber-300" : "text-ink-secondary"}`}>
        {confirmed ? `Availability confirmed ${new Date(confirmationTime).toLocaleDateString()}${confirmationStale ? " · Ask for an update" : ""}` : "Ask the lister to confirm availability"}
      </p>
      {(listing.verified || listing.featured || (onToggleCompare && !compact)) && <div className="mt-auto flex flex-col gap-3 border-t border-surface-border pt-3">
        <div className="flex flex-wrap gap-2 text-xs font-medium">
          {listing.verified && <span className="inline-flex items-center gap-1 text-primary"><ShieldCheck className="h-4 w-4" aria-hidden="true" />Verified lister</span>}
          {listing.featured && <span className="rounded-md bg-secondary px-2 py-1 text-ink-secondary">Featured</span>}
        </div>
        {onToggleCompare && !compact && <button type="button" onClick={() => onToggleCompare(listing.id)} aria-pressed={compared} aria-label={`${compared ? "Remove from comparison" : "Compare property"}: ${listing.title}`} className={`inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${compared ? "border-primary bg-primary/10 text-primary" : "border-surface-border text-ink hover:bg-surface-subtle"}`}>{compared && <Check className="h-4 w-4" aria-hidden="true" />}{compared ? "Added to compare" : "Compare"}</button>}
      </div>}
    </div>
  </article>;
}

export function ListingCardSkeleton({ compact = false }: { compact?: boolean }) {
  return <div className={`marketplace-property-card ${compact ? compactWidth : "w-full"}`} role="status" aria-label="Loading property" aria-busy="true">
    <div className="aspect-[4/3] bg-surface-subtle motion-safe:animate-pulse" aria-hidden="true" />
    <div className="marketplace-property-info space-y-3 motion-safe:animate-pulse" aria-hidden="true">
      <div className="h-6 w-1/2 rounded bg-surface-subtle" /><div className="h-5 w-4/5 rounded bg-surface-subtle" /><div className="h-4 w-3/4 rounded bg-surface-subtle" /><div className="h-4 w-1/3 rounded bg-surface-subtle" /><div className="h-11 border-t border-surface-border" />
    </div>
  </div>;
}
