/**
 * RelationshipButton (PFA M-1, boards SHIP-FR-04, 05, 06, 17): one state per
 * relationship status; red only for Add friend and Accept; Requested and
 * Friends open a sheet with Cancel request and Unfriend; hidden when off, on
 * your own profile and for a block.
 */
import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";

jest.mock("lucide-react-native", () => {
  const R = require("react");
  const RN = require("react-native");
  const stub = () => R.createElement(RN.View);
  return new Proxy({}, { get: (_t, p) => (p === "__esModule" ? true : stub) });
});
jest.mock("@/components/ui/form-sheet", () => ({
  FormSheet: ({ open, children }: { open: boolean; children: React.ReactNode }) => (open ? children : null),
}));

import { RelationshipButton } from "@/components/athlete/relationship-button";
import type { Relationship } from "@jits/shared/api/friend-requests";

const rel = (over: Partial<Relationship> = {}): Relationship => ({ enabled: true, status: "none", requestId: null, canRequest: true, ...over });

function renderButton(r: Relationship | null, busy = false) {
  const onAction = jest.fn();
  return { onAction, ...render(<RelationshipButton relationship={r} athleteName="Tristan" busy={busy} onAction={onAction} />) };
}

describe("RelationshipButton", () => {
  it.each([
    ["not read yet", null],
    ["flag off", rel({ enabled: false })],
    ["your own profile", rel({ status: "self" })],
    ["a block I made", rel({ status: "blocked", canRequest: false })],
  ])("hidden: %s", (_label, r) => {
    expect(renderButton(r).queryByTestId("athlete-relationship")).toBeNull();
  });

  it("none: Add friend sends", () => {
    const s = renderButton(rel());
    const add = s.getByTestId("athlete-relationship-add");
    expect(s.getByText("Add friend")).toBeTruthy();
    fireEvent.press(add);
    expect(s.onAction).toHaveBeenCalledWith("send");
  });

  it("none with a cooldown (or a block against me): disabled Add friend with the neutral copy", () => {
    const s = renderButton(rel({ canRequest: false }));
    const add = s.getByTestId("athlete-relationship-add");
    expect(add.props.accessibilityState.disabled).toBe(true);
    expect(s.getByText("You can't send a request right now.")).toBeTruthy();
    fireEvent.press(add);
    expect(s.onAction).not.toHaveBeenCalled();
  });

  it("outgoing: Requested opens the sheet; Cancel request cancels", () => {
    const s = renderButton(rel({ status: "outgoing", requestId: "q" }));
    expect(s.getByText("Requested")).toBeTruthy();
    expect(s.getByText("TAP TO CANCEL")).toBeTruthy();
    fireEvent.press(s.getByTestId("athlete-relationship-requested"));
    expect(s.onAction).not.toHaveBeenCalled();
    act(() => fireEvent.press(s.getByTestId("athlete-relationship-cancel")));
    expect(s.onAction).toHaveBeenCalledWith("cancel");
    expect(s.queryByTestId("athlete-relationship-sheet")).toBeNull();
  });

  it("incoming: Accept accepts; Decline opens the sheet (nothing sent yet)", () => {
    const s = renderButton(rel({ status: "incoming", requestId: "q" }));
    expect(s.getByText("Accept")).toBeTruthy();
    expect(s.getByText("Decline")).toBeTruthy();
    fireEvent.press(s.getByTestId("athlete-relationship-accept"));
    fireEvent.press(s.getByTestId("athlete-relationship-decline"));
    expect(s.onAction.mock.calls).toEqual([["accept"]]);
    expect(s.getByTestId("athlete-relationship-decline-confirm")).toBeTruthy();
    expect(s.getByText("Decline and block")).toBeTruthy();
  });

  it("the Decline sheet: Decline declines", () => {
    const s = renderButton(rel({ status: "incoming", requestId: "q" }));
    fireEvent.press(s.getByTestId("athlete-relationship-decline"));
    act(() => fireEvent.press(s.getByTestId("athlete-relationship-decline-confirm")));
    expect(s.onAction.mock.calls).toEqual([["decline"]]);
    expect(s.queryByTestId("athlete-relationship-sheet")).toBeNull();
  });

  it("the Decline sheet: Decline and block asks first, like Block athlete, then declines with a block", () => {
    const s = renderButton(rel({ status: "incoming", requestId: "q" }));
    fireEvent.press(s.getByTestId("athlete-relationship-decline"));
    fireEvent.press(s.getByTestId("athlete-relationship-decline-block"));
    expect(s.onAction).not.toHaveBeenCalled();
    expect(s.getByText("Block Tristan?")).toBeTruthy();
    act(() => fireEvent.press(s.getByTestId("athlete-relationship-block-confirm")));
    expect(s.onAction.mock.calls).toEqual([["decline_block"]]);
  });

  it("the Decline and block confirm: Cancel closes without a write", () => {
    const s = renderButton(rel({ status: "incoming", requestId: "q" }));
    fireEvent.press(s.getByTestId("athlete-relationship-decline"));
    fireEvent.press(s.getByTestId("athlete-relationship-decline-block"));
    act(() => fireEvent.press(s.getByTestId("athlete-relationship-block-cancel")));
    expect(s.onAction).not.toHaveBeenCalled();
    expect(s.queryByTestId("athlete-relationship-sheet")).toBeNull();
  });

  it("the sheet's destructive actions are outlines, never a second red fill", () => {
    const s = renderButton(rel({ status: "incoming", requestId: "q" }));
    fireEvent.press(s.getByTestId("athlete-relationship-decline"));
    fireEvent.press(s.getByTestId("athlete-relationship-decline-block"));
    const node = s.getByTestId("athlete-relationship-block-confirm");
    expect(/bg-cta/.test(JSON.stringify(node.props.className ?? node.props.style ?? ""))).toBe(false);
  });

  it("friends: Friends opens the sheet; Unfriend unfriends", () => {
    const s = renderButton(rel({ status: "friends" }));
    expect(s.getByText("Friends")).toBeTruthy();
    fireEvent.press(s.getByTestId("athlete-relationship-friends"));
    expect(s.getByText("Unfriend")).toBeTruthy();
    act(() => fireEvent.press(s.getByTestId("athlete-relationship-unfriend")));
    expect(s.onAction).toHaveBeenCalledWith("unfriend");
  });

  it("only none and incoming carry the red CTA (primary); Requested and Friends are secondary", () => {
    const variantOf = (r: Relationship, id: string) => {
      const s = renderButton(r);
      const node = s.getByTestId(id);
      const cls = JSON.stringify(node.props.className ?? node.props.style ?? "");
      s.unmount();
      return /bg-cta/.test(cls);
    };
    expect(variantOf(rel(), "athlete-relationship-add")).toBe(true);
    expect(variantOf(rel({ status: "incoming" }), "athlete-relationship-accept")).toBe(true);
    expect(variantOf(rel({ status: "incoming" }), "athlete-relationship-decline")).toBe(false);
    expect(variantOf(rel({ status: "outgoing" }), "athlete-relationship-requested")).toBe(false);
    expect(variantOf(rel({ status: "friends" }), "athlete-relationship-friends")).toBe(false);
    expect(variantOf(rel({ canRequest: false }), "athlete-relationship-add")).toBe(false);
  });
});
