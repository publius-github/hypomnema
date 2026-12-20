// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ColorSwatches from "./ColorSwatches";

describe("ColorSwatches", () => {
  it("keeps a color from outside the palette as a chosen dot of its own", () => {
    const onChange = vi.fn();
    render(<ColorSwatches value="#123456" onChange={onChange} />);
    expect(
      screen.getByRole("radio", { name: "Color: #123456" }).getAttribute("aria-checked"),
    ).toBe("true");
    expect(
      screen.getByRole("radio", { name: "No color" }).getAttribute("aria-checked"),
    ).toBe("false");
    fireEvent.click(screen.getByRole("radio", { name: "Color: #123456" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("marks a palette color and picks another", () => {
    const onChange = vi.fn();
    render(<ColorSwatches value="#22c55e" onChange={onChange} />);
    expect(
      screen.getByRole("radio", { name: "Color: green" }).getAttribute("aria-checked"),
    ).toBe("true");
    expect(screen.queryByRole("radio", { name: /#/ })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "No color" }));
    expect(onChange).toHaveBeenCalledWith(null);
  });
});
