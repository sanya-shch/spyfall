// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConfirmDialog, Modal } from ".";

afterEach(cleanup);

describe("Modal", () => {
  it("opens and closes with the `open` prop and labels itself by its title", () => {
    const { rerender } = render(
      <Modal open={false} title="Hello" onClose={() => undefined}>
        <p>content</p>
      </Modal>
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText("content")).toBeNull();

    rerender(
      <Modal open title="Hello" onClose={() => undefined}>
        <p>content</p>
      </Modal>
    );
    expect(screen.getByRole("dialog", { name: "Hello" })).toBeTruthy();
    expect(screen.getByText("content")).toBeTruthy();

    rerender(
      <Modal open={false} title="Hello" onClose={() => undefined}>
        <p>content</p>
      </Modal>
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("hands Escape and the close button to the owner instead of closing itself", async () => {
    const onClose = vi.fn();
    render(
      <Modal open title="T" onClose={onClose}>
        x
      </Modal>
    );
    const dialog = screen.getByRole("dialog");
    const escape = new Event("cancel", { cancelable: true });
    fireEvent(dialog, escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("closes on a backdrop click but not on a click inside", () => {
    const onClose = vi.fn();
    render(
      <Modal open title="T" onClose={onClose}>
        <button>inside</button>
      </Modal>
    );
    fireEvent.click(screen.getByRole("button", { name: "inside" }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("dialog"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("has no close button and ignores backdrop clicks when it cannot be dismissed", () => {
    render(
      <Modal open title="T">
        x
      </Modal>
    );
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    const dialog = screen.getByRole("dialog");
    const escape = new Event("cancel", { cancelable: true });
    fireEvent(dialog, escape);
    expect(escape.defaultPrevented).toBe(true);
    fireEvent.click(dialog);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("ConfirmDialog", () => {
  it("confirms and cancels", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        open
        title="Delete"
        description="Sure?"
        confirmLabel="Do it"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
    const dialog = screen.getByRole("dialog", { name: "Delete" });
    expect(within(dialog).getByText("Sure?")).toBeTruthy();
    const u = userEvent.setup();
    await u.click(within(dialog).getByRole("button", { name: "Do it" }));
    expect(onConfirm).toHaveBeenCalledOnce();
    await u.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
