import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  createProperty: vi.fn(),
  updateProperty: vi.fn(),
  createListing: vi.fn(),
  updateListing: vi.fn(),
  saveRooms: vi.fn(),
}));
vi.mock(
  "./property.service",
  () => ({
    propertyService: {
      createProperty: mocks.createProperty,
      updateProperty: mocks.updateProperty,
    },
  }),
);
vi.mock(
  "./listing.service",
  () => ({
    listingService: {
      createListing: mocks.createListing,
      updateListing: mocks.updateListing,
    },
  }),
);
vi.mock("./property-media.service", () => ({ propertyMediaService: {} }));
vi.mock("./legal-acceptance.service", () => ({ legalAcceptanceService: {} }));
vi.mock("./room-tour.service",()=>({roomTourService:{save: mocks.saveRooms}}));
import {
  type ListingDraftInput,
  saveListingDraft,
} from "./listing-publish.workflow";
const base: ListingDraftInput = {
  organizationId: "org",
  currentUserId: "user",
  address: "Home",
  city: "Accra",
  region: "Greater Accra",
  country: "Ghana",
  category: "house",
  listingType: "rental",
  price: 2500,
  currency: "GHS",
  status: "draft",
  visibility: "public",
  featured: false,
  whatsappEnabled: false,
};
const canonical = "https://my.matterport.com/show/?m=AbCdEf12345";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.createProperty.mockResolvedValue({ id: "property" });
  mocks.createListing.mockResolvedValue({ id: "listing" });
});
it("persists a canonical scan with a new property", async () => {
  await saveListingDraft({
    ...base,
    virtualTourUrl: canonical + "&utm_source=advert",
  });
  expect(mocks.createProperty).toHaveBeenCalledWith(
    expect.objectContaining({
      virtual_tour_url: canonical,
      organization_id: "org",
    }),
  );
});
it("updates a resumed draft and allows explicitly removing its scan", async () => {
  await saveListingDraft({
    ...base,
    propertyId: "property",
    listingId: "listing",
    virtualTourUrl: canonical,
  });
  expect(mocks.updateProperty).toHaveBeenCalledWith("property", {
    virtual_tour_url: canonical,
  });
  await saveListingDraft({
    ...base,
    propertyId: "property",
    listingId: "listing",
    virtualTourUrl: "",
  });
  expect(mocks.updateProperty).toHaveBeenLastCalledWith("property", {
    virtual_tour_url: null,
  });
});
it("preserves existing tour data when an older caller omits the field", async () => {
  await saveListingDraft({
    ...base,
    propertyId: "property",
    listingId: "listing",
  });
  expect(mocks.updateProperty).not.toHaveBeenCalled();
});
it("rejects arbitrary embeds before creating or updating any records", async () => {
  await expect(
    saveListingDraft({
      ...base,
      virtualTourUrl: "https://evil.example/iframe",
    }),
  ).rejects.toThrow("Matterport");
  expect(mocks.createProperty).not.toHaveBeenCalled();
  expect(mocks.createListing).not.toHaveBeenCalled();
  expect(mocks.updateProperty).not.toHaveBeenCalled();
});
it("does not continue saving the listing when the tour update fails", async () => {
  mocks.updateProperty.mockRejectedValue(new Error("migration unavailable"));
  await expect(
    saveListingDraft({
      ...base,
      propertyId: "property",
      listingId: "listing",
      virtualTourUrl: canonical,
    }),
  ).rejects.toThrow("migration unavailable");
  expect(mocks.updateListing).not.toHaveBeenCalled();
});
it("keeps a failed camera tour in draft and returns its IDs for retry",async()=>{
  mocks.saveRooms.mockRejectedValueOnce(new Error("upload failed"));
  const result=await saveListingDraft({...base,tourRooms:[]});
  expect(result).toMatchObject({propertyId:"property",listingId:"listing",published:false,tourUploadFailed:true});
});
