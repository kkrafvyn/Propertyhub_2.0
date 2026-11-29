// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { act } from "react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Property3DTour } from "./Property3DTour";

describe("Property3DTour", () => {
  afterEach(() => vi.useRealTimers());
  it("does not show an iframe or a tour label when no valid tour exists", () => {
    const { container, rerender } = render(
      <Property3DTour propertyName="Osu home" tourUrl={null} />,
    );
    expect(container.firstChild).toBeNull();
    rerender(
      <Property3DTour
        propertyName="Osu home"
        tourUrl="https://evil.example/drive-by"
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("opens the real 3D tour only after explicit consent and stops it", async () => {
    const user = userEvent.setup();
    render(
      <Property3DTour
        propertyName="Osu home"
        tourUrl="https://my.matterport.com/show/?m=AbCdEf12345&utm_campaign=x"
      />,
    );
    expect(screen.queryByTitle(/Interactive 3D tour of Osu home/)).not
      .toBeInTheDocument();
    const openExternal = screen.getByRole("link", { name: /Open full tour/ });
    expect(openExternal).toHaveAttribute(
      "href",
      "https://my.matterport.com/show/?m=AbCdEf12345",
    );
    expect(openExternal).toHaveAttribute("rel", "noopener noreferrer");
    await user.click(screen.getByRole("button", { name: "Start 3D tour" }));
    const iframe = screen.getByTitle("Interactive 3D tour of Osu home");
    expect(iframe).toHaveAttribute(
      "src",
      "https://my.matterport.com/show/?m=AbCdEf12345",
    );
    expect(iframe).toHaveAttribute(
      "sandbox",
      expect.stringContaining("allow-scripts"),
    );
    await user.click(screen.getByRole("button", { name: "Stop tour" }));
    expect(screen.queryByTitle("Interactive 3D tour of Osu home")).not
      .toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start 3D tour" })).toHaveFocus();
  });

  it("requires a fresh start when the property scan changes", () => {
    const view = render(
      <Property3DTour
        propertyName="Home"
        tourUrl="https://my.matterport.com/show/?m=AbCdEf12345"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Start 3D tour" }));
    view.rerender(
      <Property3DTour
        propertyName="Other home"
        tourUrl="https://my.matterport.com/show/?m=XyZaBc12345"
      />,
    );
    expect(screen.queryByTitle(/Interactive 3D tour of/)).not
      .toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start 3D tour" })).toBeVisible();
  });

  it("allows a failed embed to be retried and retains the external fallback", () => {
    render(
      <Property3DTour
        propertyName="Home"
        tourUrl="https://my.matterport.com/show/?m=AbCdEf12345"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Start 3D tour" }));
    fireEvent.error(screen.getByTitle("Interactive 3D tour of Home"));
    expect(screen.getByRole("status")).toHaveTextContent("could not load");
    expect(screen.getByRole("link", { name: /Open full tour/ })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByTitle("Interactive 3D tour of Home")).toBeVisible();
  });

  it("offers help for a slow frame without claiming the scan is available", () => {
    vi.useFakeTimers();
    render(
      <Property3DTour
        propertyName="Home"
        tourUrl="https://my.matterport.com/show/?m=AbCdEf12345"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Start 3D tour" }));
    act(() => vi.advanceTimersByTime(15000));
    expect(screen.getByText(/taking longer to connect/)).toBeVisible();
    fireEvent.load(screen.getByTitle("Interactive 3D tour of Home"));
    expect(screen.queryByText(/taking longer to connect/)).not
      .toBeInTheDocument();
  });

  it("handles unavailable fullscreen without trapping the visitor", async () => {
    render(
      <Property3DTour
        propertyName="Home"
        tourUrl="https://my.matterport.com/show/?m=AbCdEf12345"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Start 3D tour" }));
    const frame = screen.getByTitle("Interactive 3D tour of Home");
    frame.parentElement!.requestFullscreen = vi.fn().mockRejectedValue(
      new Error("not supported"),
    );
    await userEvent.click(screen.getByRole("button", { name: "Expand tour" }));
    expect(screen.getByText(/Fullscreen is unavailable/)).toBeVisible();
  });
});
