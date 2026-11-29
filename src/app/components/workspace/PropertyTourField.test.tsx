import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, it } from "vitest";
import { PropertyTourField } from "./PropertyTourField";
const url = "https://my.matterport.com/show/?m=AbCdEf12345";
function Field({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <PropertyTourField
      value={value}
      onChange={setValue}
      propertyName="Test home"
    />
  );
}
it("does not advertise a tour when a property has no scan", () => {
  render(<Field />);
  expect(screen.getByRole("textbox",{name:"Matterport tour link"})).toHaveValue("");
  expect(screen.queryByRole("button", { name: "Preview tour" })).not
    .toBeInTheDocument();
});
it("validates the link, previews only on request and can remove it", () => {
  render(<Field />);
  const input = screen.getByRole("textbox", { name: "Matterport tour link" });
  fireEvent.change(input, { target: { value: "https://other.example/scan" } });
  expect(input).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByRole("alert")).toHaveTextContent("valid Matterport");
  fireEvent.change(input, { target: { value: url } });
  expect(screen.queryByTitle(/Interactive 3D tour/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Preview tour" }));
  expect(screen.getByRole("button", { name: "Start 3D tour" })).toBeVisible();
  expect(screen.queryByTitle(/Interactive 3D tour/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Remove tour link" }));
  expect(input).toHaveValue("");
  expect(screen.queryByRole("button", { name: "Start 3D tour" })).not
    .toBeInTheDocument();
});
