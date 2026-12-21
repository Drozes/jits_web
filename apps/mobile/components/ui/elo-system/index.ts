/**
 * ELO design system primitives, mirroring apps/web/components/ui/elo-system/ 1:1.
 *
 * These primitives wrap React Native View/Text/Pressable and use NativeWind
 * classes that map to the ELO semantic tokens defined in apps/mobile/lib/tokens.ts
 * and apps/mobile/tailwind.config.js.
 *
 * For the web ⇄ mobile utility name mapping see the header of tailwind.config.js.
 */
export { Plate, type PlateVariant } from "./plate";
export { EloTile } from "./elo-tile";
export { Wordmark } from "./wordmark";
export { Avatar32 } from "./avatar-32";
export { LiveDot, LivePill } from "./live-pill";
export { MetaTag } from "./meta-tag";
export { Mono, MONO_FAMILY_CLASS, trackingFor, type MonoProps, type MonoWeight } from "./mono";
export { Label, type LabelProps, type LabelFamily, type LabelWeight } from "./label";
export { Chip } from "./chip";
export { DataRow } from "./data-row";
export { DeltaNumber } from "./delta-number";
export { OutcomeTag } from "./outcome-tag";
export { ParticipantRow } from "./participant-row";
export { RankRow } from "./rank-row";
export { RollingNumber, usePlayOnce, ROLL_MS } from "./rolling-number";
export { DeltaChip, formatDeltaChip, spokenDelta } from "./delta-chip";
export { Button, DISABLED_OPACITY, BUTTON_RADIUS, BUTTON_HEIGHT, BUTTON_MAX_FONT_SCALE, type ButtonProps, type ButtonVariant } from "./button";
export { SELECTED_SURFACE, UNSELECTED_SURFACE, selectionSurface, SelectCheck } from "./selection";
// Signup G·K kit (specs/signup-gk section 9; mobile only, no web twin).
export { StepBar, STEP_BAR_MAX_FONT_SCALE, type StepBarProps } from "./step-bar";
export { PinnedCtaBar, PINNED_BAR_KEYBOARD_GAP, PINNED_BAR_MIN_BOTTOM, type PinnedCtaBarProps } from "./pinned-cta-bar";
export { InsetFormGroup, InsetFormRow, type InsetFormGroupProps, type InsetFormRowProps } from "./inset-form-group";
export { SegmentedControl, type SegmentedControlProps, type SegmentedOption } from "./segmented-control";
export { GroupErrorLine, type GroupErrorLineProps } from "./group-error-line";
export { ThemeSwitch, THEME_SWITCH_OPTIONS, type ThemeSwitchSurface } from "./theme-switch";
