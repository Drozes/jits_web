/**
 * SearchSelect kit additions (jits-6mk1.2, spec gym-signup-private-gyms 10 J2):
 * pinned rows in every state, option sections / subtitles / tags, and the
 * async source (`options` + `onQueryChange` + `loading` + `errorText`).
 * The original behavior is covered by the submission picker and NativeSelect
 * cases at the bottom, which use no new prop.
 */
import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ textTertiary: "#8D929D", bgPrimary: "#0D0F14" }),
}));
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  return new Proxy(
    {},
    {
      get: (_t: Record<string, unknown>, prop: string) =>
        prop === "__esModule" ? true : () => R.createElement(RN.View, { testID: `icon-${prop}` }),
    },
  );
});

const mockWindow = { current: { width: 375, fontScale: 1 } };
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ ...mockWindow.current, height: 800, scale: 3 }),
}));

import {
  SearchSelect,
  searchSelectHeaderFontScaleCap,
  type SearchSelectOption,
  type SearchSelectPinned,
} from "@/components/ui/search-select";
import { NativeSelect } from "@/components/ui/native-select";

const GYMS: SearchSelectOption[] = [
  { label: "Ronin Grappling Academy", value: "g1", section: "In your city · Toronto, ON", subtitle: "Toronto, ON" },
  { label: "Ronin BJJ", value: "g2", section: "In your city · Toronto, ON", subtitle: "Toronto, ON", tag: "Not listed yet" },
  { label: "Ronin Jiu Jitsu", value: "g3", section: "Nearby", subtitle: "Mississauga, ON" },
  { label: "Ronin West", value: "g4", section: "Other cities", subtitle: "Vancouver, BC" },
];

const PINNED: SearchSelectPinned = (q) => [
  ...(q.length >= 2
    ? [{ label: `Use "${q}" as a new gym`, value: "__new__", subtitle: "Teammates can join it when they search." }]
    : []),
  { label: "Free agent (no gym)", value: "__free_agent__" },
];

const filterLocal = (q: string) =>
  GYMS.filter((g) => g.label.toLowerCase().includes(q.toLowerCase()));

const T = "gym";
const open = (s: ReturnType<typeof render>) => fireEvent.press(s.getByTestId(T));
const type = (s: ReturnType<typeof render>, q: string) =>
  fireEvent.changeText(s.getByTestId(`${T}-search`), q);

function Local({ onSelect = jest.fn() }: { onSelect?: (v: string) => void }) {
  return (
    <SearchSelect
      testID={T}
      value=""
      onSelect={onSelect}
      title="Home Gym"
      placeholder="Select your gym"
      getOptions={filterLocal}
      pinnedOptions={PINNED}
    />
  );
}

describe("SearchSelect pinned rows", () => {
  it("draws the pinned rows under the results", () => {
    const s = render(<Local />);
    open(s);
    type(s, "ronin");
    expect(s.getByTestId(`${T}-option-g1`)).toBeTruthy();
    expect(s.getByTestId(`${T}-pinned-__new__`)).toHaveTextContent(/Use "ronin" as a new gym/);
    expect(s.getByTestId(`${T}-pinned-__new__`)).toHaveTextContent(/Teammates can join it when they search\./);
    expect(s.getByTestId(`${T}-pinned-__free_agent__`)).toHaveTextContent("Free agent (no gym)");
  });

  it("keeps the pinned rows when the query matches nothing (no dead end)", () => {
    const onSelect = jest.fn();
    const s = render(<Local onSelect={onSelect} />);
    open(s);
    type(s, "zzzz");
    expect(s.queryByTestId(`${T}-option-g1`)).toBeNull();
    expect(s.getByTestId(`${T}-empty`)).toHaveTextContent("No matches.");
    expect(s.getByTestId(`${T}-pinned-__new__`)).toHaveTextContent(/Use "zzzz" as a new gym/);
    fireEvent.press(s.getByTestId(`${T}-pinned-__free_agent__`));
    expect(onSelect).toHaveBeenCalledWith("__free_agent__");
    expect(s.queryByTestId(`${T}-search`)).toBeNull();
  });

  it("shows a static pinned list on the empty query, never filtered", () => {
    const s = render(
      <SearchSelect
        testID={T}
        value=""
        onSelect={jest.fn()}
        title="Home Gym"
        placeholder="Select your gym"
        getOptions={filterLocal}
        pinnedOptions={[{ label: "Free agent (no gym)", value: "fa" }]}
      />,
    );
    open(s);
    expect(s.getByTestId(`${T}-pinned-fa`)).toBeTruthy();
    type(s, "ronin");
    expect(s.getByTestId(`${T}-pinned-fa`)).toBeTruthy();
  });

  it("marks a selected pinned row", () => {
    const s = render(
      <SearchSelect
        testID={T}
        value="__free_agent__"
        onSelect={jest.fn()}
        title="Home Gym"
        placeholder="Select your gym"
        getOptions={filterLocal}
        pinnedOptions={PINNED}
      />,
    );
    open(s);
    expect(s.getByTestId(`${T}-pinned-__free_agent__`).props.accessibilityState).toMatchObject({ selected: true });
  });
});

describe("SearchSelect sections, subtitles and tags", () => {
  it("draws one header per run of a section, in order", () => {
    const s = render(<Local />);
    open(s);
    const headers = s.getAllByRole("header").map((h) => h.props.testID);
    expect(headers).toEqual([
      `${T}-section-In your city · Toronto, ON`,
      `${T}-section-Nearby`,
      `${T}-section-Other cities`,
    ]);
    expect(s.getByTestId(`${T}-section-Nearby`)).toHaveTextContent("Nearby");
  });

  it("drops a section header when its rows are filtered out", () => {
    const s = render(<Local />);
    open(s);
    type(s, "jiu");
    expect(s.getByTestId(`${T}-section-Nearby`)).toBeTruthy();
    expect(s.queryByTestId(`${T}-section-Other cities`)).toBeNull();
    expect(s.queryByTestId(`${T}-section-In your city · Toronto, ON`)).toBeNull();
  });

  it("shows the subtitle line and the tag, and reads them in the row label", () => {
    const s = render(<Local />);
    open(s);
    const row = s.getByTestId(`${T}-option-g2`);
    expect(row).toHaveTextContent(/Ronin BJJ/);
    expect(row).toHaveTextContent(/Not listed yet/);
    expect(row).toHaveTextContent(/Toronto, ON/);
    expect(row.props.accessibilityLabel).toBe("Ronin BJJ, Not listed yet, Toronto, ON");
    expect(s.getByTestId(`${T}-option-g1`).props.accessibilityLabel).toBe(
      "Ronin Grappling Academy, Toronto, ON",
    );
  });
});

describe("SearchSelect async source", () => {
  function Async({
    options = [],
    loading = false,
    errorText,
    onQueryChange = jest.fn(),
  }: {
    options?: SearchSelectOption[];
    loading?: boolean;
    errorText?: string;
    onQueryChange?: (q: string) => void;
  }) {
    return (
      <SearchSelect
        testID={T}
        value=""
        onSelect={jest.fn()}
        title="Home Gym"
        placeholder="Select your gym"
        options={options}
        onQueryChange={onQueryChange}
        loading={loading}
        errorText={errorText}
        pinnedOptions={PINNED}
      />
    );
  }

  it("reports the trimmed query on open and on each distinct change", () => {
    const onQueryChange = jest.fn();
    const s = render(<Async onQueryChange={onQueryChange} />);
    open(s);
    expect(onQueryChange).toHaveBeenLastCalledWith("");
    type(s, "ro");
    type(s, "ro ");
    type(s, " ron");
    expect(onQueryChange.mock.calls.map((c) => c[0])).toEqual(["", "ro", "ron"]);
    fireEvent.press(s.getByTestId(`${T}-clear`));
    expect(onQueryChange).toHaveBeenLastCalledWith("");
  });

  it("shows the given options verbatim, without a local filter", () => {
    const s = render(<Async options={GYMS.slice(0, 1)} />);
    open(s);
    type(s, "does not match the label");
    expect(s.getByTestId(`${T}-option-g1`)).toBeTruthy();
  });

  it("shows a spinner while loading, with the pinned rows and no empty hint", () => {
    const s = render(<Async loading />);
    open(s);
    type(s, "ronin");
    expect(s.getByTestId(`${T}-loading`)).toBeTruthy();
    expect(s.queryByTestId(`${T}-empty`)).toBeNull();
    expect(s.getByTestId(`${T}-pinned-__new__`)).toBeTruthy();
    expect(s.getByTestId(`${T}-pinned-__free_agent__`)).toBeTruthy();
  });

  it("keeps stale results under the spinner", () => {
    const s = render(<Async loading options={GYMS.slice(0, 1)} />);
    open(s);
    expect(s.getByTestId(`${T}-loading`)).toBeTruthy();
    expect(s.getByTestId(`${T}-option-g1`)).toBeTruthy();
  });

  it("replaces results with the error copy and keeps the pinned rows", () => {
    const err = "Couldn't load gyms. Check your connection and try again.";
    const s = render(<Async options={GYMS} errorText={err} loading />);
    open(s);
    type(s, "ronin");
    expect(s.getByTestId(`${T}-error`)).toHaveTextContent(err);
    expect(s.queryByTestId(`${T}-option-g1`)).toBeNull();
    expect(s.queryByTestId(`${T}-loading`)).toBeNull();
    expect(s.queryByTestId(`${T}-empty`)).toBeNull();
    expect(s.getByTestId(`${T}-pinned-__new__`)).toBeTruthy();
    expect(s.getByTestId(`${T}-pinned-__free_agent__`)).toBeTruthy();
  });

  it("shows the no-matches copy when settled with zero results, pinned rows kept", () => {
    const s = render(<Async />);
    open(s);
    type(s, "zzzz");
    expect(s.getByTestId(`${T}-empty`)).toHaveTextContent("No matches.");
    expect(s.getByTestId(`${T}-pinned-__new__`)).toBeTruthy();
  });
});

describe("SearchSelect review additions", () => {
  it("an error hides the free-text Use row too", () => {
    const s = render(
      <SearchSelect
        testID={T}
        value=""
        onSelect={jest.fn()}
        title="City"
        placeholder="Select"
        options={[]}
        allowFreeText
        errorText="Couldn't load gyms. Check your connection and try again."
      />,
    );
    open(s);
    type(s, "Smalltown");
    expect(s.queryByTestId(`${T}-free`)).toBeNull();
    expect(s.getByTestId(`${T}-error`).props.accessibilityLiveRegion).toBe("polite");
  });

  it("repeats a header when a section recurs out of order, without key clashes", () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    const s = render(
      <SearchSelect
        testID={T}
        value=""
        onSelect={jest.fn()}
        title="Home Gym"
        placeholder="Select"
        options={[
          { label: "A", value: "a", section: "Nearby" },
          { label: "B", value: "b", section: "Other cities" },
          { label: "C", value: "c", section: "Nearby" },
          { label: "A again", value: "a", section: "Other cities" },
        ]}
      />,
    );
    open(s);
    expect(s.getAllByRole("header").map((h) => h.props.testID)).toEqual([
      `${T}-section-Nearby`,
      `${T}-section-Other cities`,
      `${T}-section-Nearby`,
      `${T}-section-Other cities`,
    ]);
    const keyWarnings = spy.mock.calls.filter((c) => String(c[0]).includes("same key"));
    spy.mockRestore();
    expect(keyWarnings).toHaveLength(0);
  });

  it("renders an option's leading glyph", () => {
    const RN = require("react-native");
    const s = render(
      <SearchSelect
        testID={T}
        value=""
        onSelect={jest.fn()}
        title="Home Gym"
        placeholder="Select"
        options={[]}
        pinnedOptions={[{ label: "New", value: "new", leading: <RN.View testID="lead-plus" /> }]}
      />,
    );
    open(s);
    expect(s.getByTestId("lead-plus")).toBeTruthy();
  });
});

describe("SearchSelect controlled open", () => {
  function Controlled({
    onQueryChange = jest.fn(),
    onOpen = jest.fn(),
  }: {
    onQueryChange?: (q: string) => void;
    onOpen?: () => void;
  }) {
    const [isOpen, setOpen] = React.useState(false);
    const [last, setLast] = React.useState("");
    const RN = require("react-native");
    return (
      <>
        <SearchSelect
          testID={T}
          value=""
          onSelect={(v) => {
            // A pick of "new" hands over to a sheet: the parent closes the picker.
            if (v === "__new__") setOpen(false);
          }}
          title="Home Gym"
          placeholder="Select"
          options={[]}
          pinnedOptions={PINNED}
          open={isOpen}
          onOpenChange={setOpen}
          initialQuery={last}
          onQueryChange={(q) => {
            setLast(q);
            onQueryChange(q);
          }}
          onOpen={onOpen}
        />
        <RN.Pressable testID="reopen" onPress={() => setOpen(true)} />
      </>
    );
  }

  it("the trigger and Done go through onOpenChange", () => {
    const s = render(<Controlled />);
    open(s);
    expect(s.getByTestId(`${T}-search`)).toBeTruthy();
    fireEvent.press(s.getByTestId(`${T}-close`));
    expect(s.queryByTestId(`${T}-search`)).toBeNull();
  });

  it("stays closed when the parent ignores the open request", () => {
    const onOpenChange = jest.fn();
    const s = render(
      <SearchSelect
        testID={T}
        value=""
        onSelect={jest.fn()}
        title="Home Gym"
        placeholder="Select"
        options={[]}
        open={false}
        onOpenChange={onOpenChange}
      />,
    );
    open(s);
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(s.queryByTestId(`${T}-search`)).toBeNull();
  });

  it("reopens on initialQuery and reports it (Cancel on the New gym sheet keeps the query)", () => {
    const onQueryChange = jest.fn();
    const onOpen = jest.fn();
    const s = render(<Controlled onQueryChange={onQueryChange} onOpen={onOpen} />);
    open(s);
    expect(onOpen).toHaveBeenCalledTimes(1);
    type(s, "ronin bjj");
    fireEvent.press(s.getByTestId(`${T}-pinned-__new__`));
    expect(s.queryByTestId(`${T}-search`)).toBeNull();
    fireEvent.press(s.getByTestId("reopen"));
    expect(s.getByTestId(`${T}-search`).props.value).toBe("ronin bjj");
    expect(s.getByTestId(`${T}-pinned-__new__`)).toHaveTextContent(/Use "ronin bjj" as a new gym/);
    expect(onQueryChange).toHaveBeenLastCalledWith("ronin bjj");
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it("uncontrolled still resets the query on every open and reports onOpenChange", () => {
    const onOpenChange = jest.fn();
    const s = render(
      <SearchSelect
        testID={T}
        value=""
        onSelect={jest.fn()}
        title="Home Gym"
        placeholder="Select"
        getOptions={filterLocal}
        onOpenChange={onOpenChange}
      />,
    );
    open(s);
    type(s, "ronin");
    fireEvent.press(s.getByTestId(`${T}-close`));
    open(s);
    expect(s.getByTestId(`${T}-search`).props.value).toBe("");
    expect(onOpenChange.mock.calls.map((c) => c[0])).toEqual([true, false, true]);
  });
});

describe("SearchSelect reopen with a parent-owned query", () => {
  it("never renders the previous query's rows on the reopening frame", () => {
    const rendered: string[] = [];
    function Probe({ id }: { id: string }) {
      rendered.push(id);
      return null;
    }
    function Parent() {
      const [q, setQ] = React.useState("");
      const options = q ? [{ label: `match ${q}`, value: "m", leading: <Probe id={q} /> }] : [];
      return (
        <SearchSelect
          testID={T}
          value=""
          onSelect={jest.fn()}
          title="City"
          placeholder="Select"
          options={options}
          onQueryChange={setQ}
        />
      );
    }
    const s = render(<Parent />);
    open(s);
    type(s, "ron");
    expect(rendered).toContain("ron");
    fireEvent.press(s.getByTestId(`${T}-close`));
    rendered.length = 0;
    open(s);
    expect(rendered).not.toContain("ron");
    expect(s.queryByTestId(`${T}-option-m`)).toBeNull();
  });
});

describe("SearchSelect reports exactly one query per opening", () => {
  const reports = (fn: jest.Mock, q: string) => fn.mock.calls.filter((c) => c[0] === q).length;

  it("uncontrolled open, close, open with nothing typed reports \"\" twice", () => {
    const onQueryChange = jest.fn();
    const s = render(
      <SearchSelect
        testID={T}
        value=""
        onSelect={jest.fn()}
        title="Home Gym"
        placeholder="Select"
        options={[]}
        onQueryChange={onQueryChange}
      />,
    );
    open(s);
    fireEvent.press(s.getByTestId(`${T}-close`));
    open(s);
    expect(onQueryChange.mock.calls.map((c) => c[0])).toEqual(["", ""]);
  });

  function Controlled({
    onQueryChange,
    initialQuery,
  }: {
    onQueryChange: (q: string) => void;
    initialQuery?: string;
  }) {
    const [isOpen, setOpen] = React.useState(false);
    const RN = require("react-native");
    return (
      <>
        <SearchSelect
          testID={T}
          value=""
          onSelect={jest.fn()}
          title="Home Gym"
          placeholder="Select"
          options={[]}
          open={isOpen}
          onOpenChange={setOpen}
          initialQuery={initialQuery}
          onQueryChange={onQueryChange}
        />
        <RN.Pressable testID="reopen" onPress={() => setOpen(true)} />
      </>
    );
  }

  it("a parent-driven reopen on the typed query reports it again exactly once", () => {
    const onQueryChange = jest.fn();
    const s = render(<Controlled onQueryChange={onQueryChange} initialQuery="ron" />);
    open(s);
    type(s, "");
    type(s, "ron");
    fireEvent.press(s.getByTestId(`${T}-close`));
    const before = reports(onQueryChange, "ron");
    fireEvent.press(s.getByTestId("reopen"));
    expect(s.getByTestId(`${T}-search`).props.value).toBe("ron");
    expect(reports(onQueryChange, "ron") - before).toBe(1);
  });

  it("a parent that opens from onOpenChange gets one report per opening", () => {
    const onQueryChange = jest.fn();
    const s = render(<Controlled onQueryChange={onQueryChange} />);
    open(s);
    expect(reports(onQueryChange, "")).toBe(1);
    fireEvent.press(s.getByTestId(`${T}-close`));
    open(s);
    expect(reports(onQueryChange, "")).toBe(2);
    fireEvent.press(s.getByTestId(`${T}-close`));
    fireEvent.press(s.getByTestId("reopen"));
    expect(reports(onQueryChange, "")).toBe(3);
  });

  it("after the parent ignores a trigger request, its own later open still reports", () => {
    const onQueryChange = jest.fn();
    function Ignoring() {
      const [isOpen, setOpen] = React.useState(false);
      const [, bump] = React.useState(0);
      const RN = require("react-native");
      return (
        <>
          <SearchSelect
            testID={T}
            value=""
            onSelect={jest.fn()}
            title="Home Gym"
            placeholder="Select"
            options={[]}
            open={isOpen}
            onOpenChange={() => bump((n) => n + 1)}
            onQueryChange={onQueryChange}
          />
          <RN.Pressable testID="reopen" onPress={() => setOpen(true)} />
        </>
      );
    }
    const s = render(<Ignoring />);
    open(s);
    expect(s.queryByTestId(`${T}-search`)).toBeNull();
    expect(reports(onQueryChange, "")).toBe(1);
    fireEvent.press(s.getByTestId("reopen"));
    expect(s.getByTestId(`${T}-search`)).toBeTruthy();
    expect(reports(onQueryChange, "")).toBe(2);
  });
});

describe("existing callers are unchanged", () => {
  it("a plain list has no headers, no pinned rows and the old empty states", () => {
    const opts = [
      { label: "Atos", value: "a" },
      { label: "Alliance", value: "b" },
    ];
    const s = render(
      <SearchSelect
        testID={T}
        value="a"
        displayLabel="Atos"
        onSelect={jest.fn()}
        title="Home Gym"
        placeholder="Select"
        getOptions={(q) => opts.filter((o) => o.label.toLowerCase().includes(q.toLowerCase()))}
        emptyHint="Start typing to search."
      />,
    );
    expect(s.getByLabelText("Home Gym, Atos")).toBeTruthy();
    open(s);
    expect(s.queryAllByRole("header")).toHaveLength(0);
    expect(s.getByTestId(`${T}-option-a`).props.accessibilityLabel).toBe("Atos");
    expect(s.queryByTestId(`${T}-loading`)).toBeNull();
    type(s, "zzz");
    expect(s.getByTestId(`${T}-empty`)).toHaveTextContent("No matches.");
    expect(s.queryByTestId(/-pinned-/)).toBeNull();
  });

  it("free text keeps the Use row first and Done commits it", () => {
    const onSelect = jest.fn();
    const s = render(
      <SearchSelect
        testID={T}
        value=""
        onSelect={onSelect}
        title="City"
        placeholder="Select your city"
        getOptions={() => [{ label: "Austin, TX, USA", value: "Austin, TX, USA" }]}
        allowFreeText
      />,
    );
    open(s);
    type(s, "Smalltown");
    expect(s.getByTestId(`${T}-free`)).toHaveTextContent('Use "Smalltown"');
    fireEvent(s.getByTestId(`${T}-search`), "submitEditing");
    expect(onSelect).toHaveBeenCalledWith("Smalltown");
  });

  it("NativeSelect still filters locally and shows the selected label", () => {
    const onChange = jest.fn();
    const s = render(
      <NativeSelect
        value="b"
        onValueChange={onChange}
        options={[
          { label: "Atos", value: "a" },
          { label: "Alliance", value: "b" },
        ]}
        placeholder="Select your gym"
      />,
    );
    expect(s.getByText("Alliance")).toBeTruthy();
    fireEvent.press(s.getByLabelText("Select your gym, Alliance"));
    fireEvent.changeText(s.getByLabelText("Search Select your gym"), "ato");
    expect(s.queryByText("Alliance")).toBeTruthy(); // the closed trigger
    fireEvent.press(s.getByLabelText("Atos"));
    expect(onChange).toHaveBeenCalledWith("a");
  });

  it("NativeSelect passes pinned rows through and labels a selected pinned value", () => {
    const s = render(
      <NativeSelect
        value="fa"
        onValueChange={jest.fn()}
        options={[{ label: "Atos", value: "a" }]}
        pinnedOptions={[{ label: "Free agent (no gym)", value: "fa" }]}
        placeholder="Select your gym"
      />,
    );
    expect(s.getByLabelText("Select your gym, Free agent (no gym)")).toBeTruthy();
  });
});

describe("hint (jits-6mk1.4 nit: TalkBack must not read it twice)", () => {
  function Hinted({ open, hint }: { open: boolean; hint: string | null }) {
    return (
      <SearchSelect
        testID={T}
        value=""
        onSelect={jest.fn()}
        title="City"
        placeholder="Select your city"
        options={[]}
        open={open}
        onOpenChange={jest.fn()}
        hint={hint}
      />
    );
  }

  it("announces the hint an opening starts with, and draws it without a live region", () => {
    const { AccessibilityInfo } = require("react-native");
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions").mockImplementation(() => {});
    const s = render(<Hinted open hint="No problem. Type your city." />);
    expect(announce).toHaveBeenCalledWith("No problem. Type your city.", { queue: true });
    expect(s.getByTestId(`${T}-hint`).props.accessibilityLiveRegion).toBe("none");
    announce.mockRestore();
  });

  it("a hint that arrives after the opening is a polite live region (it was not announced)", () => {
    const { AccessibilityInfo } = require("react-native");
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions").mockImplementation(() => {});
    const s = render(<Hinted open hint={null} />);
    s.rerender(<Hinted open hint="Later note" />);
    expect(announce).not.toHaveBeenCalled();
    expect(s.getByTestId(`${T}-hint`).props.accessibilityLiveRegion).toBe("polite");
    announce.mockRestore();
  });
});

describe("autoFocusSearch (jits-6mk1.4 review N3)", () => {
  const Picker = ({ autoFocusSearch }: { autoFocusSearch?: boolean }) => (
    <SearchSelect
      testID={T}
      value=""
      onSelect={jest.fn()}
      title="Home Gym"
      placeholder="Select your gym"
      options={GYMS}
      open
      onOpenChange={jest.fn()}
      autoFocusSearch={autoFocusSearch}
    />
  );
  it("focuses the search by default", () => {
    expect(render(<Picker />).getByTestId(`${T}-search`).props.autoFocus).toBe(true);
  });
  it("leaves it unfocused when asked (the app opened it itself)", () => {
    expect(render(<Picker autoFocusSearch={false} />).getByTestId(`${T}-search`).props.autoFocus).toBe(false);
  });
});

describe("Done (design conformance: a header action is ink, never red text)", () => {
  it("draws the Done label in ink-2 with its caps style; its accessible name matches the visible label (WCAG 2.5.3)", () => {
    const s = render(<Local />);
    open(s);
    const close = s.getByTestId(`${T}-close`);
    expect(close.props.accessibilityLabel).toBe("Done");
    const label = s.getByTestId(`${T}-done-label`);
    expect(label).toHaveTextContent("Done");
    expect(label.props.className).toMatch(/\btext-ink-2\b/);
    expect(label.props.className).toMatch(/\bfont-heading\b/);
    expect(label.props.className).toMatch(/\buppercase\b/);
    expect(label.props.className).toMatch(/\btracking-caps-l\b/);
    expect(label.props.className).not.toMatch(/\btext-(cta|negative)\b/);
  });
});

describe("the overlay header at the largest text sizes (jits-643p.22: HOME GYM touched DONE at AX5)", () => {
  /** Upper bounds at 1x, as the header computes them: 0.8em a capital plus caps-l tracking. */
  const titleW = (title: string) => title.length * (0.8 * 12 + 1.68);
  const DONE_W = 4 * (0.8 * 14 + 1.68);
  afterEach(() => {
    mockWindow.current = { width: 375, fontScale: 1 };
  });

  it("caps the title and Done at the largest hundredth where both fit one row with the gap: 2.37 at 375pt, 1.98 at 320pt", () => {
    expect(searchSelectHeaderFontScaleCap("Home Gym", 375)).toBe(2.37);
    expect(searchSelectHeaderFontScaleCap("Home Gym", 320)).toBe(1.98);
    // Never below 1, however long the title.
    expect(searchSelectHeaderFontScaleCap("A very long picker title for a narrow phone", 320)).toBe(1);
    for (const w of [320, 375, 430]) {
      const s = searchSelectHeaderFontScaleCap("Home Gym", w);
      expect((titleW("Home Gym") + DONE_W) * s + 10.5).toBeLessThanOrEqual(w - 28 + 1e-9);
    }
  });

  it("320pt at AX5: both header texts carry the cap, the row keeps a gap and the title may wrap, never overlap", () => {
    mockWindow.current = { width: 320, fontScale: 3.1 };
    const s = render(<Local />);
    open(s);
    const title = s.getByTestId(`${T}-title`);
    const done = s.getByTestId(`${T}-done-label`);
    expect(title).toHaveTextContent("Home Gym");
    expect(title.props.maxFontSizeMultiplier).toBe(1.98);
    expect(done.props.maxFontSizeMultiplier).toBe(1.98);
    expect(title.props.className).toMatch(/\bflex-shrink\b/);
    let row = title.parent;
    while (row && !/justify-between/.test(String(row.props.className ?? ""))) row = row.parent;
    expect(row?.props.className).toMatch(/\bgap-3\b/);
    expect(title.props.adjustsFontSizeToFit).toBeUndefined();
    expect(done.props.adjustsFontSizeToFit).toBeUndefined();
  });

  it("1x is unchanged: the same caps classes, the cap only bites past the system scale", () => {
    const s = render(<Local />);
    open(s);
    const title = s.getByTestId(`${T}-title`);
    expect(title.props.className).toMatch(/\bfont-heading text-small text-ink uppercase tracking-caps-l\b/);
    expect(title.props.maxFontSizeMultiplier).toBeGreaterThan(1);
  });
});
