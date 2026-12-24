/**
 * Connect Claude copy and formatting (jr_be spec 027, contracts 12.2 and
 * 12.3, amendments 3 and 5). The words are the contract's, verbatim: change them
 * there first.
 * Dates are `D MMMM` in the phone's time zone.
 */
import type { LinkedComputer, LinkedComputerOs, StaffLinkBlocker } from "@jits/shared/api";
import type { DomainErrorCode } from "@jits/shared/api";

export const CONNECT_CLAUDE_COPY = {
  section: "Staff",
  title: "Connect Claude",
  intro:
    "Let Claude on your computer use your staff access. Run the login command on that computer, then type the code it shows.",
  codeLabel: "Code",
  codeWarning: "ELO RATED and Claude will never send you a code. If someone sent you one, do not type it.",
  continue: "Continue",
  listTitle: "Connected computers",
  listFooter: "Connected computers stay connected when you sign out of this app.",
  listEmpty: "No computers connected.",
  disconnect: "Disconnect",
  disconnectAll: "Disconnect all",
  disconnectAllMine: "Disconnect all my computers",
  otherTitle: "Other staff computers",
  /** A disconnect whose answer was lost: the server may or may not have done it. */
  disconnectUnconfirmed: "We could not confirm that. Check the list or try again.",
  cancel: "Cancel",
  disconnectOne: {
    title: "Disconnect this computer?",
    body: "Claude on it stops working on its next request. A download already running can finish.",
  },
  disconnectEvery: {
    title: "Disconnect all your computers?",
    body: "Claude on them stops working on its next request. A download already running can finish.",
    othersStay: "Other staff members' computers stay connected.",
  },
  confirm: {
    title: "Connect this computer?",
    nameLabel: "Name given by the computer",
    osLabel: "System reported by the computer",
    startedLabel: "Started",
    scopesLabel: "It will be able to",
    staysLabel: "Stays connected",
    stays: "90 days, or until unused for 30 days",
    look: "Look at the computer. It should now say: Your phone opened this request. If it does not, this is not your computer.",
    onlyIfYou: "Only continue if you typed the login command yourself. Claude will never ask you to connect a computer.",
    switchLabel: "This computer is in front of me and I started this just now.",
    connect: "Connect computer",
    notNow: "Not now",
    notMe: "I did not start this",
  },
  refused: "Request refused. Nothing was connected. An alert was sent.",
  /** An approve or deny whose answer was lost: never say that nothing changed. */
  unconfirmed: {
    confirm: "We could not confirm that. The computer may be connected. Try again.",
    elsewhere: "We could not confirm that. Check Connected computers below, or try again.",
    /** `account_check` while an approve is in doubt: its usual words say nothing was connected. */
    accountCheck:
      "This account has a sign-in method we do not recognise. The computer may be connected. If you did not add it, change your password and tell Mattie.",
  },
  mayBeConnected:
    "This computer may be connected. Check Connected computers and disconnect it if you do not want it.",
  /** A failed status read: says what happened and claims nothing about the server. */
  statusOffline: "You are offline.",
  statusFailed: "Something went wrong.",
  retry: "Try again",
} as const;

const UNKNOWN_MESSAGE = "Something went wrong. Nothing changed. Try again.";

const ERROR_MESSAGES: Partial<Record<DomainErrorCode, string>> = {
  STAFF_LINK_NOT_ALLOWED: "This account cannot connect a computer.",
  STAFF_LINK_SIGN_IN_METHOD: "To connect a computer, sign out, then sign in with Google or Apple.",
  STAFF_LINK_ACCOUNT_CHECK:
    "This account has a sign-in method we do not recognise. Nothing was connected. If you did not add it, change your password and tell Mattie.",
  STAFF_LINK_LOCKED: "Too many wrong codes. Try again in 10 minutes.",
  STAFF_LINK_CODE_NOT_VALID:
    "That code did not work. Codes change every minute. Type the code the computer shows now.",
  STAFF_LINK_COMPUTER_GONE: "The computer stopped waiting. Run the login command again on it.",
  STAFF_LINK_OFF: "Connecting new computers is turned off right now.",
  STAFF_LINK_ALERTS_NOT_READY:
    "Alerts cannot be delivered, so connecting is paused. Check that notifications are on for every staff member.",
  STAFF_LINK_TOO_MANY: "You already have 3 computers. Disconnect one first.",
  STAFF_LINK_UPDATE_APP: "Update the app to connect a computer.",
  STAFF_LINK_REQUEST_GONE: "This request ended. Run the login command again on the computer.",
  STAFF_LINK_OFFLINE: "You are offline. Nothing changed. Try again.",
};

export function staffLinkMessage(code: DomainErrorCode): string {
  return ERROR_MESSAGES[code] ?? UNKNOWN_MESSAGE;
}

/** No answer that says what happened: a call that changes something may or may not have. */
export function isUnconfirmed(code: DomainErrorCode): boolean {
  return code === "STAFF_LINK_OFFLINE" || code === "UNKNOWN";
}

export function statusErrorMessage(code: DomainErrorCode): string {
  return code === "STAFF_LINK_OFFLINE" ? CONNECT_CLAUDE_COPY.statusOffline : CONNECT_CLAUDE_COPY.statusFailed;
}

const BLOCKER_CODES: Record<StaffLinkBlocker, DomainErrorCode> = {
  not_allowed: "STAFF_LINK_NOT_ALLOWED",
  sign_in_method: "STAFF_LINK_SIGN_IN_METHOD",
  account_check: "STAFF_LINK_ACCOUNT_CHECK",
  linking_off: "STAFF_LINK_OFF",
  alerts_not_ready: "STAFF_LINK_ALERTS_NOT_READY",
  too_many: "STAFF_LINK_TOO_MANY",
};

export function blockerMessage(blocker: StaffLinkBlocker): string {
  return staffLinkMessage(BLOCKER_CODES[blocker]);
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** `D MMMM` in the phone's time zone; empty for a date that does not parse. */
export function formatDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;

export function lastUsedText(lastUsedAt: string | null, now: number = Date.now()): string {
  const at = lastUsedAt ? Date.parse(lastUsedAt) : NaN;
  if (Number.isNaN(at)) return "Never used";
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return "Last used just now";
  if (minutes < 60) return `Last used ${plural(minutes, "minute")}`;
  if (minutes < 24 * 60) return `Last used ${plural(Math.floor(minutes / 60), "hour")}`;
  return `Last used on ${formatDay(lastUsedAt as string)}`;
}

export function computerUseLine(computer: LinkedComputer, now?: number): string {
  return `Connected ${formatDay(computer.connected_at)} · ${lastUsedText(computer.last_used_at, now)}`;
}

export function endsLine(computer: LinkedComputer): string {
  return `Ends ${formatDay(computer.expires_at)}`;
}

export function ownerLine(computer: LinkedComputer): string | null {
  if (computer.mine) return null;
  return computer.owner_name ? `${computer.owner_name}'s computer` : "Another staff member's computer";
}

export function startedText(secondsAgo: number): string {
  const minutes = Math.floor(Math.max(0, secondsAgo) / 60);
  return minutes < 1 ? "Less than a minute ago" : plural(minutes, "minute");
}

export function osText(os: LinkedComputerOs): string {
  return os === "windows" ? "Windows" : os === "mac" ? "Mac" : "Other";
}

const SCOPE_TEXT: Record<string, string> = {
  "data.read": "Read staff data",
  "data.read_sensitive": "Read sensitive data",
  "highlight.read": "Read highlight data",
  "audit.read": "Read the audit log",
  "footage.download": "Download match footage",
  "footage.download_original": "Download original footage",
};

export function scopeText(scope: string): string {
  return Object.prototype.hasOwnProperty.call(SCOPE_TEXT, scope)
    ? SCOPE_TEXT[scope]
    : `Other staff access: ${safeComputerText(scope)}`;
}

export function sameNameText(connectedAt: string): string {
  return `You already connected a computer with this name on ${formatDay(connectedAt)}.`;
}

export function connectedText(expiresAt: string): string {
  return `Computer connected. Claude can use your staff access on this computer until ${formatDay(expiresAt)}.`;
}

/** Control, zero-width and bidirectional override characters: they could hide or reorder text around a name. */
const INVISIBLE_RE = /[\u0000-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]+/g;
/** Stacked combining marks draw outside their line box: keep at most two in a row. */
const STACKED_MARKS_RE =
  /([\u0300-\u036F\u0483-\u0489\u0591-\u05C7\u0610-\u061A\u064B-\u065F\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\u1AB0-\u1AFF\u1DC0-\u1DFF\u20D0-\u20FF\uFE20-\uFE2F]{2})[\u0300-\u036F\u0483-\u0489\u0591-\u05C7\u0610-\u061A\u064B-\u065F\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\u1AB0-\u1AFF\u1DC0-\u1DFF\u20D0-\u20FF\uFE20-\uFE2F]+/g;
const MAX_COMPUTER_TEXT = 80;

/** Text a computer or a person chose, made safe to show on one bounded block. */
export function safeComputerText(value: string): string {
  const clean = value
    .replace(INVISIBLE_RE, " ")
    .replace(STACKED_MARKS_RE, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > MAX_COMPUTER_TEXT ? `${clean.slice(0, MAX_COMPUTER_TEXT)}…` : clean;
}

export const CODE_LENGTH = 8;

/** The typed code without spaces or dashes, upper-cased, at most 8 characters. */
export function cleanCode(typed: string): string {
  return typed.replace(/[\s\-‐-―−]/g, "").toUpperCase().slice(0, CODE_LENGTH);
}

/** `XXXX-XXXX` as it is typed. */
export function formatCode(typed: string): string {
  const code = cleanCode(typed);
  return code.length > 4 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}
