import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Card } from "./Card";
import { MetricCard } from "./MetricCard";
import { ListingCard } from "../baytmiftah/ListingCard";
import type { MarketplaceListingCard } from "../baytmiftah/listing-mappers";

const listing: MarketplaceListingCard = { id: "preview", title: "Courtyard apartment", location: "Accra", priceLabel: "GHS 2,500/mo", listingType: "rent", bedrooms: 0, rating: null, verified: true, featured: true, photos: Array.from({length: 7}, (_, i) => `/photo-${i}.jpg`) };
function Path() { return <output aria-label="Current path">{useLocation().pathname}</output>; }
afterEach(() => vi.useRealTimers());

describe("card interactions", () => {
  it("links to a real tour section only when the scan URL is valid", () => {
    const view=render(<MemoryRouter><ListingCard listing={{...listing,tourUrl:"https://other.example/scan"}}/></MemoryRouter>);
    expect(screen.queryByRole("link",{name:/Explore 3D tour/})).not.toBeInTheDocument();
    view.rerender(<MemoryRouter><ListingCard listing={{...listing,tourUrl:"https://my.matterport.com/show/?m=AbCdEf12345"}}/></MemoryRouter>);
    expect(screen.getByRole("link",{name:/Explore 3D tour/})).toHaveAttribute("href","/property/preview#property-3d-tour");
  });
  it("distinguishes unknown availability from a stale confirmation", () => {
    const view = render(<MemoryRouter><ListingCard listing={listing} /></MemoryRouter>);
    expect(screen.getByText("Ask the lister to confirm availability")).toBeVisible();
    view.rerender(<MemoryRouter><ListingCard listing={{...listing, availabilityConfirmedAt:"2020-01-01T00:00:00Z"}} /></MemoryRouter>);
    expect(screen.getByText(/Availability confirmed.*Ask for an update/)).toBeVisible();
    view.rerender(<MemoryRouter><ListingCard listing={{...listing, availabilityConfirmedAt:"2999-01-01T00:00:00Z"}} /></MemoryRouter>);
    expect(screen.getByText("Ask the lister to confirm availability")).toBeVisible();
  });
  it("supports Enter and Space on actionable cards, and leaves static cards out of the tab order", () => {
    const activate = vi.fn();
    const { container } = render(<><Card onClick={activate}>Open record</Card><Card>Summary only</Card></>);
    const card = screen.getByRole("button", {name: "Open record"});
    expect(card).toHaveAttribute("tabindex", "0");
    fireEvent.keyDown(card, {key: "Enter"}); fireEvent.keyDown(card, {key: " "});
    expect(activate).toHaveBeenCalledTimes(2);
    expect(container.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
  });
  it("does not activate a parent card when using a nested action", () => {
    const parent = vi.fn(), child = vi.fn();
    render(<Card onClick={parent}><span>Record</span><button onClick={child}>More</button></Card>);
    fireEvent.click(screen.getByRole("button", {name: "More"}));
    fireEvent.keyDown(screen.getByRole("button", {name: "More"}), {key: "Enter"});
    expect(child).toHaveBeenCalledOnce(); expect(parent).not.toHaveBeenCalled();
  });
  it("shows both metric context and comparison period", () => {
    render(<MetricCard title="Collections" value="GHS 4,000" subtitle="Completed payments only" trend={{value: "+5%", label: "Compared with last month"}} />);
    expect(screen.getByText("Completed payments only")).toBeVisible();
    expect(screen.getByText("Compared with last month")).toBeVisible();
  });
  it("keeps save and compare controls outside property links and exposes selected states", () => {
    const save = vi.fn(), compare = vi.fn();
    const { container } = render(<MemoryRouter><ListingCard listing={listing} saved compared onToggleSave={save} onToggleCompare={compare} /><Path /></MemoryRouter>);
    expect(container.querySelector("a button")).toBeNull();
    const saveButton = screen.getByRole("button", {name: /Remove from saved/});
    expect(saveButton).toHaveAttribute("aria-pressed", "true"); fireEvent.click(saveButton);
    fireEvent.click(screen.getByRole("button", {name: /Remove from comparison/}));
    expect(save).toHaveBeenCalledWith("preview"); expect(compare).toHaveBeenCalledWith("preview");
    expect(screen.getByLabelText("Current path")).toHaveTextContent("/");
    fireEvent.click(screen.getByRole("link", {name: "Courtyard apartment", exact: true}));
    expect(screen.getByLabelText("Current path")).toHaveTextContent("/property/preview");
  });
  it("keeps photos still and provides accurate manual counts beyond five images", () => {
    vi.useFakeTimers();
    render(<MemoryRouter><ListingCard listing={listing} /></MemoryRouter>);
    vi.advanceTimersByTime(12000);
    expect(screen.getByText("Photo 1 of 7")).toBeVisible();
    for (let i=0;i<5;i++) fireEvent.click(screen.getByRole("button", {name: /Next photo/}));
    expect(screen.getByText("Photo 6 of 7")).toBeVisible();
  });
  it("recovers from a failed photo when moving to another image and labels studios accurately", () => {
    render(<MemoryRouter><ListingCard listing={listing} /></MemoryRouter>);
    fireEvent.error(screen.getByRole("img", {name: listing.title}));
    expect(screen.getByText("Photo unavailable")).toBeVisible();
    fireEvent.click(screen.getByRole("button", {name: /Next photo/}));
    expect(screen.getByRole("img", {name: listing.title})).toHaveAttribute("src", "/photo-1.jpg");
    expect(screen.getByText("Studio")).toBeVisible();
    expect(screen.getByText("Verified lister")).toBeVisible();
    expect(screen.queryByText("Guest favourite")).not.toBeInTheDocument();
  });
});
