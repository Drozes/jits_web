/**
 * Connect Claude copy and formatting (jr_be spec 027, contracts 12.2, 12.3).
 * The expected strings are typed out from the contract, never imported.
 */
import {
  blockerMessage,
  cleanCode,
  computerUseLine,
  connectedText,
  endsLine,
  formatCode,
  formatDay,
  lastUsedText,
  osText,
  ownerLine,
  safeComputerText,
  sameNameText,
  scopeText,
  staffLinkMessage,
  startedText,
} from "@/lib/staff/connect-claude-copy";

const MAC = {
  link_id: "d1",
  name: "Test Mac",
  os: "mac" as const,
  connected_at: "2026-12-24T12:00:00+00:00",
  last_used_at: null,
  expires_at: "2027-03-24T12:00:00+00:00",
  mine: true,
  owner_name: null,
};

describe("messages (12.3)", () => {
  it.each([
    ["STAFF_LINK_NOT_ALLOWED", "This account cannot connect a computer."],
    ["STAFF_LINK_SIGN_IN_METHOD", "To connect a computer, sign out, then sign in with Google or Apple."],
    [
      "STAFF_LINK_ACCOUNT_CHECK",
      "This account has a sign-in method we do not recognise. Nothing was connected. If you did not add it, change your password and tell Mattie.",
    ],
    ["STAFF_LINK_LOCKED", "Too many wrong codes. Try again in 10 minutes."],
    ["STAFF_LINK_CODE_NOT_VALID", "That code did not work. Codes change every minute. Type the code the computer shows now."],
    ["STAFF_LINK_COMPUTER_GONE", "The computer stopped waiting. Run the login command again on it."],
    ["STAFF_LINK_OFF", "Connecting new computers is turned off right now."],
    [
      "STAFF_LINK_ALERTS_NOT_READY",
      "Alerts cannot be delivered, so connecting is paused. Check that notifications are on for every staff member.",
    ],
    ["STAFF_LINK_TOO_MANY", "You already have 3 computers. Disconnect one first."],
    ["STAFF_LINK_UPDATE_APP", "Update the app to connect a computer."],
    ["STAFF_LINK_REQUEST_GONE", "This request ended. Run the login command again on the computer."],
    ["STAFF_LINK_OFFLINE", "You are offline. Nothing changed. Try again."],
    ["UNKNOWN", "Something went wrong. Nothing changed. Try again."],
    ["RPC_MISSING", "Something went wrong. Nothing changed. Try again."],
  ] as const)("%s", (code, message) => {
    expect(staffLinkMessage(code)).toBe(message);
  });

  it("each blocker reads as its refusal", () => {
    expect(blockerMessage("not_allowed")).toBe(staffLinkMessage("STAFF_LINK_NOT_ALLOWED"));
    expect(blockerMessage("sign_in_method")).toBe(staffLinkMessage("STAFF_LINK_SIGN_IN_METHOD"));
    expect(blockerMessage("account_check")).toBe(staffLinkMessage("STAFF_LINK_ACCOUNT_CHECK"));
    expect(blockerMessage("linking_off")).toBe(staffLinkMessage("STAFF_LINK_OFF"));
    expect(blockerMessage("alerts_not_ready")).toBe(staffLinkMessage("STAFF_LINK_ALERTS_NOT_READY"));
    expect(blockerMessage("too_many")).toBe(staffLinkMessage("STAFF_LINK_TOO_MANY"));
  });
});

describe("formatting", () => {
  it("dates are D MMMM in the phone's zone (America/Toronto here)", () => {
    expect(formatDay("2026-12-24T12:00:00+00:00")).toBe("24 December");
    // 02:00 UTC is still the previous day in Toronto.
    expect(formatDay("2027-01-03T02:00:00+00:00")).toBe("2 January");
    expect(formatDay("nope")).toBe("");
  });

  it("last used: just now, minutes, hours, then the date, singular for 1", () => {
    const now = Date.parse("2026-12-24T12:00:00Z");
    const ago = (seconds: number) => new Date(now - seconds * 1000).toISOString();
    expect(lastUsedText(null, now)).toBe("Never used");
    expect(lastUsedText(ago(59), now)).toBe("Last used just now");
    expect(lastUsedText(ago(60), now)).toBe("Last used 1 minute ago");
    expect(lastUsedText(ago(59 * 60), now)).toBe("Last used 59 minutes ago");
    expect(lastUsedText(ago(60 * 60), now)).toBe("Last used 1 hour ago");
    expect(lastUsedText(ago(2 * 60 * 60), now)).toBe("Last used 2 hours ago");
    expect(lastUsedText(ago(24 * 60 * 60), now)).toBe("Last used on 23 December");
  });

  it("the row lines", () => {
    expect(computerUseLine(MAC)).toBe("Connected 24 December · Never used");
    expect(endsLine(MAC)).toBe("Ends 24 March");
    expect(ownerLine(MAC)).toBeNull();
    expect(ownerLine({ ...MAC, mine: false, owner_name: "Thomas" })).toBe("Thomas's computer");
    expect(ownerLine({ ...MAC, mine: false })).toBe("Another staff member's computer");
  });

  it("the confirm values", () => {
    expect(startedText(0)).toBe("Less than a minute ago");
    expect(startedText(59)).toBe("Less than a minute ago");
    expect(startedText(60)).toBe("1 minute ago");
    expect(startedText(185)).toBe("3 minutes ago");
    expect([osText("windows"), osText("mac"), osText("other")]).toEqual(["Windows", "Mac", "Other"]);
    expect(
      [
        "data.read",
        "data.read_sensitive",
        "highlight.read",
        "audit.read",
        "footage.download",
        "footage.download_original",
        "admin.write",
        "toString",
      ].map(scopeText),
    ).toEqual([
      "Read staff data",
      "Read sensitive data",
      "Read highlight data",
      "Read the audit log",
      "Download match footage",
      "Download original footage",
      "Other staff access: admin.write",
      "Other staff access: toString",
    ]);
    expect(sameNameText("2027-01-03T17:00:00+00:00")).toBe(
      "You already connected a computer with this name on 3 January.",
    );
    expect(connectedText("2027-03-24T12:00:00+00:00")).toBe(
      "Computer connected. Claude can use your staff access on this computer until 24 March.",
    );
  });
});

describe("safeComputerText", () => {
  it("drops newlines, bidi overrides and zero-width characters", () => {
    expect(safeComputerText("My\nMac\u202Eevil\u200B\u2066 x\u0007")).toBe("My Mac evil x");
  });
  it("holds stacked combining marks to two", () => {
    expect(safeComputerText(`a${"\u0301".repeat(40)}b`)).toBe("a\u0301\u0301b");
  });
  it("caps the length", () => {
    const out = safeComputerText("x".repeat(500));
    expect(out).toHaveLength(81);
    expect(out.endsWith("…")).toBe(true);
  });
  it("leaves an ordinary name alone", () => {
    expect(safeComputerText("Élodie's MacBook-Pro (2)")).toBe("Élodie's MacBook-Pro (2)");
  });
});

describe("the typed code", () => {
  it("drops spaces and dashes, upper-cases and stops at 8", () => {
    expect(cleanCode(" ab cd-12 34zz")).toBe("ABCD1234");
    expect(cleanCode("ab\u2014cd\u20131")).toBe("ABCD1");
  });
  it("shows XXXX-XXXX as it is typed, with no stuck dash", () => {
    expect(formatCode("abcd")).toBe("ABCD");
    expect(formatCode("abcde")).toBe("ABCD-E");
    expect(formatCode("ABCD-")).toBe("ABCD");
    expect(formatCode("abcd12345")).toBe("ABCD-1234");
  });
});
