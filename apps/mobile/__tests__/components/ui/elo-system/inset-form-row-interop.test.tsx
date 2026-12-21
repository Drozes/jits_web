/**
 * InsetFormRow with NativeWind's JSX interop active, as on a device.
 *
 * babel compiles JSX through nativewind's jsxImportSource. Outside jest,
 * react-native-css-interop's wrap-jsx registers its runtime components and
 * swaps Text, TextInput, Pressable, View... for "CssInterop.<Name>" wrappers,
 * so an element's `type` is never `Text` there. Under NODE_ENV=test that
 * registration is skipped. That is why `a11y` is a required prop and never
 * inferred from element types: this suite registers the runtime components
 * itself and proves both modes behave on the wrapped types.
 */
import * as React from "react";
import { Pressable, Text, TextInput } from "react-native";
import { render } from "@testing-library/react-native";
import { InsetFormRow } from "@/components/ui/elo-system/inset-form-group";

// What wrap-jsx does on a device (it is skipped when NODE_ENV is "test").
require("react-native-css-interop/dist/runtime/components");

describe("InsetFormRow under the NativeWind interop wrapper", () => {
  it("the interop wrapper is active: Text elements are not of type Text", () => {
    const el = <Text>x</Text>;
    expect(el.type).not.toBe(Text);
    expect((el.type as { displayName?: string }).displayName).toBe("CssInterop.Text");
    expect((<TextInput />).type).not.toBe(TextInput);
  });

  it('a11y="value": the row is one element read as label, value', () => {
    const u = render(
      <InsetFormRow testID="row" label="Born" a11y="value">
        <Text>Mar 4, 1994</Text>
      </InsetFormRow>,
    );
    expect(u.getByTestId("row").props.accessible).toBe(true);
    const label = u.getByText("Born");
    expect(label.props.accessibilityElementsHidden).toBeUndefined();
    expect(label.props.importantForAccessibility).toBeUndefined();
    expect(u.getByText("Mar 4, 1994").props.accessibilityLabel).toBeUndefined();
  });

  it('a11y="control" with a TextInput: the input takes the row label and the label text is hidden', () => {
    const u = render(
      <InsetFormRow testID="row" label="Email" a11y="control">
        <TextInput testID="email" />
      </InsetFormRow>,
    );
    expect(u.getByTestId("email").props.accessibilityLabel).toBe("Email");
    expect(u.getByTestId("row").props.accessible).toBeUndefined();
    const label = u.getByText("Email", { includeHiddenElements: true });
    expect(label.props.accessibilityElementsHidden).toBe(true);
    expect(label.props.importantForAccessibility).toBe("no");
  });

  it('a11y="control" with a chip button: the button takes the row label', () => {
    const u = render(
      <InsetFormRow label="Born" a11y="control">
        <Pressable testID="chip" accessibilityRole="button" onPress={jest.fn()}>
          <Text>Mar 4, 1994</Text>
        </Pressable>
      </InsetFormRow>,
    );
    expect(u.getByTestId("chip").props.accessibilityLabel).toBe("Born");
  });
});
