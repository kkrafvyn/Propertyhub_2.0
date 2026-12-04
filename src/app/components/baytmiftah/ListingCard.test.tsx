import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { ListingCard } from "./ListingCard";

afterEach(() => vi.useRealTimers());

function Location() {
  return <output data-testid="current-path">{useLocation().pathname}</output>;
}

it("keeps saving, comparing and changing photos separate from opening the property", () => {
  vi.useFakeTimers();
  const save = vi.fn();
  const compare = vi.fn();
  render(
    <MemoryRouter initialEntries={["/search"]}>
      <Location />
      <Routes>
        <Route path="/search" element={<ListingCard listing={{ id: "home-1", title: "Garden apartment", location: "Accra", priceLabel: "GHS 2,500/mo", listingType: "rent", bedrooms: 2, rating: null, photos: ["/front.webp", "/living.webp"] }} onToggleSave={save} onToggleCompare={compare} />} />
        <Route path="/property/:id" element={<p>Property details</p>} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Save property" }));
  fireEvent.click(screen.getByRole("button", { name: "Compare" }));
  fireEvent.click(screen.getByRole("button", { name: "Next photo" }));
  expect(save).toHaveBeenCalledWith("home-1");
  expect(compare).toHaveBeenCalledWith("home-1");
  expect(screen.getByLabelText("Photo 2 of 2")).toBeTruthy();
  expect(screen.getByTestId("current-path").textContent).toBe("/search");
  fireEvent.click(screen.getByRole("link", { name: /Garden apartment/ }));
  expect(screen.getByTestId("current-path").textContent).toBe("/property/home-1");
});
