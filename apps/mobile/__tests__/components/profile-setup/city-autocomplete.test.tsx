/**
 * CityAutocomplete strict mode (jits-6mk1.2, spec gym-signup-private-gyms
 * 5.1 and 10 J2): list-only labels from @jits/shared/geo, no free text, no
 * Use row, no commit on Done, and onNoMatch for the unsupported-city log.
 * The default (free text) mode is checked to stay as the setup step uses it.
 */
import * as React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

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

// jest runs without --experimental-vm-modules, so the lazy import() is swapped
// for the real module behind an already-resolved promise.
jest.mock("@/lib/profile-setup/load-city-dataset", () => ({
  loadCityDataset: () => Promise.resolve(require("@jits/shared/geo")),
}));

import { CityAutocomplete } from "@/components/profile-setup/city-autocomplete";

const T = "city";
const TORONTO = "Toronto, ON, Canada";

async function openAndLoad(s: ReturnType<typeof render>) {
  fireEvent.press(s.getByTestId(T));
  // The dataset is a lazy import(); let it resolve.
  await act(async () => {
    await Promise.resolve();
  });
}
const type = (s: ReturnType<typeof render>, q: string) =>
  fireEvent.changeText(s.getByTestId(`${T}-search`), q);

describe("CityAutocomplete strict", () => {
  it("offers only list labels and never a Use row", async () => {
    const s = render(<CityAutocomplete testID={T} value="" onChange={jest.fn()} strict />);
    await openAndLoad(s);
    type(s, "toronto");
    await waitFor(() => expect(s.getByTestId(`${T}-option-${TORONTO}`)).toBeTruthy());
    expect(s.queryByTestId(`${T}-free`)).toBeNull();
  });

  it("returns a picked list label", async () => {
    const onChange = jest.fn();
    const s = render(<CityAutocomplete testID={T} value="" onChange={onChange} strict />);
    await openAndLoad(s);
    type(s, "toronto");
    await waitFor(() => expect(s.getByTestId(`${T}-option-${TORONTO}`)).toBeTruthy());
    fireEvent.press(s.getByTestId(`${T}-option-${TORONTO}`));
    expect(onChange).toHaveBeenCalledWith(TORONTO);
  });

  it("rejects free text: Done never commits and no Use row exists", async () => {
    const onChange = jest.fn();
    const s = render(<CityAutocomplete testID={T} value="" onChange={onChange} strict />);
    await openAndLoad(s);
    type(s, "Qqzxville");
    expect(s.queryByTestId(`${T}-free`)).toBeNull();
    fireEvent(s.getByTestId(`${T}-search`), "submitEditing");
    fireEvent.press(s.getByTestId(`${T}-close`));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("hides suggestions that are not list labels", async () => {
    const s = render(
      <CityAutocomplete
        testID={T}
        value=""
        onChange={jest.fn()}
        strict
        suggestions={[TORONTO, "Toronto"]}
      />,
    );
    await openAndLoad(s);
    await waitFor(() => expect(s.getByTestId(`${T}-option-${TORONTO}`)).toBeTruthy());
    expect(s.queryByTestId(`${T}-option-Toronto`)).toBeNull();
  });

  it("shows the given no-match copy and reports each new unmatched query once", async () => {
    const onNoMatch = jest.fn();
    const copy =
      "Only US and Canada cities for now. Pick Free agent (no gym) and you can add your gym later.";
    const s = render(
      <CityAutocomplete
        testID={T}
        value=""
        onChange={jest.fn()}
        strict
        onNoMatch={onNoMatch}
        noMatchesText={copy}
      />,
    );
    await openAndLoad(s);
    type(s, "Qqzxville");
    await waitFor(() => expect(onNoMatch).toHaveBeenCalledWith("Qqzxville"));
    expect(s.getByTestId(`${T}-empty`)).toHaveTextContent(copy);
    type(s, "Qqzxville ");
    type(s, "toronto");
    type(s, "Qqzxvillez");
    await waitFor(() => expect(onNoMatch).toHaveBeenCalledTimes(2));
    expect(onNoMatch).toHaveBeenLastCalledWith("Qqzxvillez");
  });

  it("does not report a one-letter query or a matching one", async () => {
    const onNoMatch = jest.fn();
    const s = render(
      <CityAutocomplete testID={T} value="" onChange={jest.fn()} strict onNoMatch={onNoMatch} />,
    );
    await openAndLoad(s);
    type(s, "q");
    type(s, "toronto");
    await waitFor(() => expect(s.getByTestId(`${T}-option-${TORONTO}`)).toBeTruthy());
    expect(onNoMatch).not.toHaveBeenCalled();
  });
});

describe("CityAutocomplete default (free text) is unchanged", () => {
  it("offers the Use row and commits typed text on Done", async () => {
    const onChange = jest.fn();
    const s = render(<CityAutocomplete testID={T} value="" onChange={onChange} />);
    await openAndLoad(s);
    type(s, "Qqzxville");
    expect(s.getByTestId(`${T}-free`)).toHaveTextContent('Use "Qqzxville"');
    fireEvent(s.getByTestId(`${T}-search`), "submitEditing");
    expect(onChange).toHaveBeenCalledWith("Qqzxville");
  });

  it("shows non-list suggestions before typing", async () => {
    const s = render(
      <CityAutocomplete testID={T} value="" onChange={jest.fn()} suggestions={["Toronto"]} />,
    );
    await openAndLoad(s);
    expect(s.getByTestId(`${T}-option-Toronto`)).toBeTruthy();
  });
});
