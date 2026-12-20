// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Backdrop } from "./dialogs";

describe("Backdrop", () => {
  it("Escape closes only the topmost of two dialogs, which stands over the other", () => {
    const outer = vi.fn();
    const inner = vi.fn();
    const { rerender } = render(
      <Backdrop label="List" onCancel={outer}>
        <span>list</span>
      </Backdrop>,
    );
    rerender(
      <>
        <Backdrop label="List" onCancel={outer}>
          <span>list</span>
        </Backdrop>
        <Backdrop label="Task" onCancel={inner}>
          <span>task</span>
        </Backdrop>
      </>,
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(inner).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
    const zOf = (name: string) =>
      Number(
        (screen.getByRole("dialog", { name }).parentElement as HTMLElement).style.zIndex,
      );
    expect(zOf("Task")).toBeGreaterThan(zOf("List"));
  });

  it("leaves an Escape a field inside has used to the field", () => {
    const cancel = vi.fn();
    render(
      <Backdrop label="Task" onCancel={cancel}>
        <input
          aria-label="Subtask"
          onKeyDown={(e) => {
            if (e.key === "Escape") e.preventDefault();
          }}
        />
      </Backdrop>,
    );
    fireEvent.keyDown(screen.getByLabelText("Subtask"), { key: "Escape" });
    expect(cancel).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});
