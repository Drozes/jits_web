import { fireEvent, render } from "@testing-library/react-native";
import { Modal } from "react-native";
import {
  STORE_REQUIRED_DEFAULT_BODY,
  STORE_REQUIRED_TITLE,
  StoreUpdateRequiredModal,
} from "@/components/updates/store-update-required-modal";
import {
  STORE_RECOMMENDED_BODY,
  STORE_RECOMMENDED_TITLE,
  StoreUpdateRecommendedModal,
} from "@/components/updates/store-update-recommended-modal";

describe("StoreUpdateRequiredModal", () => {
  function setup(message: string | null = null) {
    const onUpdate = jest.fn();
    return { ...render(<StoreUpdateRequiredModal message={message} onUpdate={onUpdate} />), onUpdate };
  }

  it("shows the approved title and default body", () => {
    expect(STORE_REQUIRED_TITLE).toBe("Update required");
    expect(STORE_REQUIRED_DEFAULT_BODY).toBe(
      "This version of ELO RATED is no longer supported. Update from the App Store to keep using the app.",
    );
    const { getByText } = setup();
    expect(getByText("Update required")).toBeTruthy();
    expect(getByText(STORE_REQUIRED_DEFAULT_BODY)).toBeTruthy();
  });

  it("the server message replaces the body", () => {
    const { getByText, queryByText } = setup("Version 1.0 is retired.");
    expect(getByText("Version 1.0 is retired.")).toBeTruthy();
    expect(queryByText(STORE_REQUIRED_DEFAULT_BODY)).toBeNull();
  });

  it("has exactly one button, Update", () => {
    const { getAllByRole, getByText, onUpdate } = setup();
    expect(getAllByRole("button")).toHaveLength(1);
    fireEvent.press(getByText("Update"));
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  it("cannot be dismissed: no close control, back is a no-op", () => {
    const { queryByText, queryByLabelText, UNSAFE_getByType, onUpdate } = setup();
    expect(queryByLabelText(/dismiss|close/i)).toBeNull();
    expect(queryByText(/dismiss|close|later|cancel/i)).toBeNull();
    const modal = UNSAFE_getByType(Modal);
    expect(modal.props.transparent).toBe(false);
    modal.props.onRequestClose();
    expect(onUpdate).not.toHaveBeenCalled();
    expect(UNSAFE_getByType(Modal).props.visible).toBe(true);
  });
});

describe("StoreUpdateRecommendedModal", () => {
  function setup() {
    const onUpdate = jest.fn();
    const onLater = jest.fn();
    return { ...render(<StoreUpdateRecommendedModal onUpdate={onUpdate} onLater={onLater} />), onUpdate, onLater };
  }

  it("shows the approved copy and Update and Later", () => {
    expect(STORE_RECOMMENDED_TITLE).toBe("New version available");
    expect(STORE_RECOMMENDED_BODY).toBe(
      "Update ELO RATED from the App Store for the latest features and fixes.",
    );
    const { getByText, getAllByRole, onUpdate, onLater } = setup();
    expect(getByText(STORE_RECOMMENDED_TITLE)).toBeTruthy();
    expect(getByText(STORE_RECOMMENDED_BODY)).toBeTruthy();
    expect(getAllByRole("button")).toHaveLength(2);
    fireEvent.press(getByText("Update"));
    expect(onUpdate).toHaveBeenCalledTimes(1);
    fireEvent.press(getByText("Later"));
    expect(onLater).toHaveBeenCalledTimes(1);
  });

  it("Android back counts as Later", () => {
    const { UNSAFE_getByType, onLater } = setup();
    UNSAFE_getByType(Modal).props.onRequestClose();
    expect(onLater).toHaveBeenCalledTimes(1);
  });
});

it("store copy has no long dashes", () => {
  const dash = String.fromCharCode(0x2014);
  for (const s of [
    STORE_REQUIRED_TITLE,
    STORE_REQUIRED_DEFAULT_BODY,
    STORE_RECOMMENDED_TITLE,
    STORE_RECOMMENDED_BODY,
  ]) {
    expect(s.includes(dash)).toBe(false);
  }
});
