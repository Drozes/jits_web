/**
 * The feed list's sticky day heading wrapper, reporting the heading's cell
 * where it really is.
 *
 * React Native pins a sticky heading by wrapping its list cell. The cell then
 * measures itself against that wrapper, so the list files every day heading at
 * y = 0. From those places the list works out what to draw (a binary search)
 * and how tall the spacers standing in for the rest must be. A few screens
 * down, both come out wrong: posts on screen are left out, or the content
 * above them is several cards short, which moves the window, which moves the
 * content back, about ten times a second with the scroll standing still.
 *
 * The wrapper is a direct child of the list content, so its layout is the
 * cell's real place: it is handed to the cell, and the cell's own is turned
 * off. The props read off the cell are those of VirtualizedListCellRenderer.
 */
import * as React from "react";
import type { LayoutChangeEvent } from "react-native";

interface CellProps {
  cellKey: string;
  index: number;
  onCellLayout?: (event: LayoutChangeEvent, cellKey: string, index: number) => void;
}

interface WrapperProps {
  children: React.ReactElement<CellProps>;
  onLayout: (event: LayoutChangeEvent) => void;
}

// ScrollView's own default, which the package root does not export.
const ScrollViewStickyHeader = require("react-native/Libraries/Components/ScrollView/ScrollViewStickyHeader")
  .default as React.ComponentType<WrapperProps>;

export function FeedStickyHeader(props: WrapperProps) {
  const cell = React.Children.only(props.children);
  const { cellKey, index, onCellLayout } = cell.props;
  return (
    // The rest of the props, the list's ref among them, go through untouched.
    <ScrollViewStickyHeader
      {...props}
      onLayout={(event) => {
        props.onLayout(event);
        onCellLayout?.(event, cellKey, index);
      }}
    >
      {React.cloneElement(cell, { onCellLayout: undefined })}
    </ScrollViewStickyHeader>
  );
}
