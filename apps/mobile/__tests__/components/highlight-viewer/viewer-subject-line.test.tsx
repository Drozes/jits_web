/**
 * The viewer's subject line leads with a 28px face (PFA M-2, SHIP AV-2-5):
 * decorative and on the ON_MEDIA edge; no name, no face.
 *
 * Source: apps/mobile/components/highlight-viewer/viewer-subject-line.tsx
 */
import * as React from "react";
import { render } from "@testing-library/react-native";
import { ViewerSubjectLine } from "@/components/highlight-viewer/viewer-subject-line";

const hidden = { includeHiddenElements: true };

describe("ViewerSubjectLine face", () => {
  it("draws a 28px face before the name, and the label stays the line's own", () => {
    const v = render(<ViewerSubjectLine name="Dana Okafor" tag="FRIEND" a11y=", from a friend" photoUrl={null} />);
    const plate = v.getByTestId("viewer-subject-face-plate", hidden);
    expect(plate.props.style).toEqual(expect.objectContaining({ width: 28, height: 28 }));
    expect(v.getByText("D·O", hidden)).toBeTruthy();
    expect(v.getByTestId("viewer-subject").props.accessibilityLabel).toBe("Dana Okafor, from a friend");
  });

  it("a tag-only line has no face", () => {
    const v = render(<ViewerSubjectLine name={null} tag="YOU TIMED" a11y=", from a match you timed" />);
    expect(v.queryByTestId("viewer-subject-face-plate", hidden)).toBeNull();
  });
});
