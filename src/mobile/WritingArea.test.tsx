// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import WritingArea from "./WritingArea";

const area = () => screen.getByRole<HTMLTextAreaElement>("textbox");
const show = (value: string) => (
  <WritingArea value={value} onChange={() => {}} className="" />
);

it("keeps the caret on its words when a save stamps the header", () => {
  const { rerender } = render(show("Last edited: 10:00\n\none two three"));
  const at = area().value.indexOf("two");
  area().setSelectionRange(at, at);
  rerender(show("Last edited: 10:07\n\none two three"));
  expect(area().value).toContain("10:07");
  expect(area().selectionStart).toBe(at);
});

it("moves the caret with its words when text comes in above it", () => {
  const { rerender } = render(show("one two three"));
  area().setSelectionRange(4, 7);
  rerender(show("Created: today\n\none two three"));
  const { value, selectionStart, selectionEnd } = area();
  expect(value.slice(selectionStart, selectionEnd)).toBe("two");
});

it("leaves a CRLF text alone and hands over what is typed", () => {
  const onChange = vi.fn();
  const text = "one\r\ntwo";
  const { rerender } = render(
    <WritingArea value={text} onChange={onChange} className="" />,
  );
  area().setSelectionRange(1, 1);
  rerender(<WritingArea value={text} onChange={onChange} className="x" />);
  expect(area().selectionStart).toBe(1);
  fireEvent.change(area(), { target: { value: "one!\ntwo" } });
  expect(onChange).toHaveBeenCalledWith("one!\ntwo");
});

it("takes back an edit that is refused", () => {
  render(<WritingArea value="one" onChange={() => false} className="" />);
  fireEvent.change(area(), { target: { value: "one!" } });
  expect(area().value).toBe("one");
});
