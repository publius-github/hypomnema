// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AddBar } from "./controls";

vi.mock("@tauri-apps/api/app", () => ({
  onBackButtonPress: () => Promise.resolve({ unregister: () => Promise.resolve() }),
}));

const KINDS = [
  { id: "list", label: "List", placeholder: "New list" },
  { id: "group", label: "Group", placeholder: "New group" },
] as const;

const type = (placeholder: string, value: string) =>
  fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });

describe("AddBar", () => {
  it("opens the kind's focused field and folds back after an add", () => {
    const onAdd = vi.fn();
    render(<AddBar kinds={KINDS} onAdd={onAdd} />);
    fireEvent.click(screen.getByText("+ Group"));
    expect(document.activeElement).toBe(screen.getByPlaceholderText("New group"));
    type("New group", "  Home ");
    fireEvent.click(screen.getByText("Add"));
    expect(onAdd).toHaveBeenCalledWith("Home", "group");
    expect(screen.getByText("+ List")).toBeTruthy();
  });

  it("stays open and empty with keepOpen", () => {
    render(<AddBar kinds={KINDS} keepOpen onAdd={vi.fn()} />);
    fireEvent.click(screen.getByText("+ List"));
    type("New list", "One");
    fireEvent.keyDown(screen.getByPlaceholderText("New list"), { key: "Enter" });
    expect(screen.getByPlaceholderText<HTMLInputElement>("New list").value).toBe("");
  });

  it("folds when left empty, not when left with text", () => {
    render(<AddBar kinds={KINDS} onAdd={vi.fn()} />);
    fireEvent.click(screen.getByText("+ List"));
    type("New list", "One");
    fireEvent.blur(screen.getByPlaceholderText("New list"));
    type("New list", "");
    fireEvent.blur(screen.getByPlaceholderText("New list"));
    expect(screen.queryByPlaceholderText("New list")).toBeNull();
  });

  it("gives the text back when the add is refused", async () => {
    render(<AddBar kinds={KINDS} onAdd={() => Promise.resolve(false)} />);
    fireEvent.click(screen.getByText("+ List"));
    type("New list", "One");
    await act(async () => {
      fireEvent.click(screen.getByText("Add"));
    });
    expect(screen.getByPlaceholderText<HTMLInputElement>("New list").value).toBe("One");
  });

  it("opens from outside", () => {
    const onOpened = vi.fn();
    render(<AddBar kinds={KINDS} onAdd={vi.fn()} openNow onOpened={onOpened} />);
    expect(document.activeElement).toBe(screen.getByPlaceholderText("New list"));
    expect(onOpened).toHaveBeenCalled();
  });
});
