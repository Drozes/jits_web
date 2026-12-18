/**
 * InsetFormRow with NativeWind's JSX interop active, as on a device.
 *
 * babel compiles JSX through nativewind's jsxImportSource. Outside jest,
 * react-native-css-interop's wrap-jsx registers its runtime components and
 * swaps Text, TextInput, Pressable, View... for "CssInterop.<Name>" wrappers,
 * so an element's `type` is never `Text` there. Under NODE_ENV=test that
 * registration is skipped, which hid a bug: plain value rows fell into
 * "control" mode and read only the label. This suite registers the runtime
 * components itself so every element below is created with the wrapped type.
 */
import * as React from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { render } from "@testing-library/react-native";
import { InsetFormRow } from "@/components/ui/elo-system/inset-form-group";
import { isControlElement } from "@/lib/a11y/is-control-element";

// What wrap-jsx does on a device (it is skipped when NODE_ENV is "test").
require("react-native-css-interop/dist/runtime/components");

describe("InsetFormRow under the NativeWind interop wrapper", () => {
  it("the interop wrapper is active: Text elements are not of type Text", () => {
    const el = <Text>x</Text>;
    expect(el.type).not.toBe(Text);
    expect((el.type as { displayName?: string }).displayName).toBe("CssInterop.Text");
    expect((<TextInput />).type).not.toBe(TextInput);
  });

  it("a plain value row is one element read as label, value", () => {
    const u = render(
      <InsetFormRow testID="row" label="Born">
        <Text>Mar 4, 1994</Text>
      </InsetFormRow>,
    );
    expect(u.getByTestId("row").props.accessible).toBe(true);
    const label = u.getByText("Born");
    expect(label.props.accessibilityElementsHidden).toBeUndefined();
    expect(label.props.importantForAccessibility).toBeUndefined();
    expect(u.getByText("Mar 4, 1994").props.accessibilityLabel).toBeUndefined();
  });

  it("a string value row is one element too", () => {
    const u = render(<InsetFormRow testID="row" label="Weight">170 lbs</InsetFormRow>);
    expect(u.getByTestId("row").props.accessible).toBe(true);
  });

  it("a TextInput row: the input takes the row label and the label text is hidden", () => {
    const u = render(
      <InsetFormRow testID="row" label="Email">
        <TextInput testID="email" />
      </InsetFormRow>,
    );
    expect(u.getByTestId("email").props.accessibilityLabel).toBe("Email");
    expect(u.getByTestId("row").props.accessible).toBeUndefined();
    const label = u.getByText("Email", { includeHiddenElements: true });
    expect(label.props.accessibilityElementsHidden).toBe(true);
    expect(label.props.importantForAccessibility).toBe("no");
  });

  it("a chip button row (onPress): the button takes the row label", () => {
    const u = render(
      <InsetFormRow label="Born">
        <Pressable testID="chip" accessibilityRole="button" onPress={jest.fn()}>
          <Text>Mar 4, 1994</Text>
        </Pressable>
      </InsetFormRow>,
    );
    expect(u.getByTestId("chip").props.accessibilityLabel).toBe("Born");
  });

  it("an explicit a11y wins over the inference", () => {
    const u = render(
      <InsetFormRow testID="row" label="Born" a11y="control">
        <View testID="custom" />
      </InsetFormRow>,
    );
    expect(u.getByTestId("custom").props.accessibilityLabel).toBe("Born");
    expect(u.getByTestId("row").props.accessible).toBeUndefined();
  });
});

/** An app input that is not named TextInput: recognised by onChangeText. */
const CustomField = (_: { onChangeText?: (text: string) => void }) => null;

describe("isControlElement", () => {
  it("is true for TextInput (wrapped or bare), onPress, onChangeText and interactive roles", () => {
    expect(isControlElement(<TextInput />)).toBe(true);
    expect(isControlElement(React.createElement(TextInput))).toBe(true);
    expect(isControlElement(<CustomField onChangeText={jest.fn()} />)).toBe(true);
    expect(isControlElement(<Pressable onPress={jest.fn()} />)).toBe(true);
    expect(isControlElement(<View accessibilityRole="button" />)).toBe(true);
    expect(isControlElement(<View role="switch" />)).toBe(true);
  });

  it("is false for text, strings, static roles and plain views", () => {
    expect(isControlElement(<Text>x</Text>)).toBe(false);
    expect(isControlElement("x")).toBe(false);
    expect(isControlElement(3)).toBe(false);
    expect(isControlElement(<Text accessibilityRole="text">x</Text>)).toBe(false);
    expect(isControlElement(<View accessibilityRole="none" />)).toBe(false);
    expect(isControlElement(<View />)).toBe(false);
  });
});
