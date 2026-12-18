# Sheet

Sheet is the bottom sheet chrome for every modal surface: a panel-tier sheet with 8px top corners, a hairline top edge, a 30x4 ink-3 handle, a brand caps title, and the shared 55% black scrim behind it.

**Status: Shipped.** Every gorhom sheet (Share Profile through the shadcn `Sheet` wrapper; the notifications panel, highlight pre-share, drift prompt and Your numbers sheets as direct `BottomSheetModal`s; the report, block and highlight feedback forms through `FormSheet`) spreads `useSheetChrome()` from `components/ui/sheet.tsx`: the `panel` background with 8px top corners, a square bottom and a `hairline` top edge, the 30x4 `ink-3` handle, a background with no VoiceOver stop, and the Reduce-Motion-aware present. `SheetBackdrop` is the one `on-media-scrim` backdrop. `SheetTitle` is the brand caps title. RN `Modal` pickers (date of birth, the Film tab's opponent picker) use `SHEET_RADIUS`, the same scrim and `useModalAnimation("slide")`.

## Props, variants, states

API (`components/ui/sheet.tsx`): `Sheet`, `SheetTrigger` (`asChild`), `SheetContent` (`snapPoints`, default `["50%", "90%"]`; pan down to close), `SheetHeader` (6px gap, 10.5px bottom padding), `SheetFooter`, `SheetTitle` (role header), `SheetDescription`, `SheetClose`, `controllerRef`. Content padding 14px. Shared chrome for any `BottomSheetModal`: `useSheetChrome()` (spread it), `SheetBackdrop` (`pressBehavior` `close` by default), `SheetBackground`, `sheetBackgroundStyle(tokens)`, `sheetHandleIndicatorStyle(tokens)`, `SHEET_RADIUS`.

| Part | Value |
|---|---|
| Background | `panel`, top corners `radius-sheet` 8px, square bottom, 1px `hairline` top edge |
| Handle | gorhom indicator 30x4, `ink-3` |
| Title | DM Sans 700 14px caps, tracking 1.68px, `ink` (same as Notifications) |
| Description | Inter 13px, `ink-2` |
| Scrim | `on-media-scrim` (black 55%): `SheetBackdrop`, `bg-on-media-scrim`, `ON_MEDIA.scrim` |

States: closed, open at a snap point, dragging, closing. The challenge prompt is centred by decision and keeps `PROMPT_RADIUS` 8.

**Shipped variants on the same chrome:**

- **FormSheet** (`components/ui/form-sheet.tsx`): a state-driven sheet around a short form (the report sheet, the block sheet, highlight feedback). Dynamic height (`enableDynamicSizing`), keyboard aware (`keyboardBehavior` `interactive`), and while a submit is running (`busy`) no swipe close and no backdrop close.
- **Your numbers** (`components/layout/your-numbers-sheet.tsx`, opened from the header rating): dynamic height that never grows past the top safe area (`topInset`), the content scrolls inside it (`BottomSheetScrollView`), and its fixed-shape values cap text at 1.3x.
- **Report and block sheets** (`components/moderation/content-report-sheet.tsx`, `athlete-moderation-sheet.tsx`): FormSheets.
- **Centred dialogs, not sheets** (documented exceptions): the challenge prompt, the AI consent dialog (`components/moderation/ai-consent-sheet.tsx`, an RN `Modal` that fades in, `rounded-lg` `panel` card) and the go-live location prompt.

**Fixed on development, ships with the next OTA.** The SearchSelect overlay (`components/ui/search-select.tsx`, the gym picker and other searchable pickers) is a full-pane RN `Modal`, not a sheet. Its dismiss action (visible label `DONE`, VoiceOver label "Close", now "Done" on development) was drawn in DM Sans caps in `signal-red` text (`text-cta`); on development (fix/design-conformance-drift) it is `ink-2` text, the rule for a dismiss action in an overlay header. Red is reserved for the one primary CTA. Until the OTA lands, the installed app still shows red text; do not copy it.

The preview's content is the real Share Profile sheet (`components/share-profile-sheet.tsx`): accent Plate with the athlete's name, ELO, record in mono and weight in lbs, the red "Share my number" CTA with lucide Share2, and the privacy note with lucide Info.

## Tokens used

`panel`, `hairline`, `ink`, `ink-2`, `ink-3`, `on-media-scrim`, `radius-sheet` 8px; content uses `plate`, `signal-red`, `on-signal`, `negative`, `radius-plate`, `radius-button`.

## Motion

"Sheet / modal present" (Reactive registry row): gorhom sheets slide on a `fast` (240ms) brand ease-out timing (`useSheetAnimationConfigs()`, inside `useSheetChrome()`), RN `Modal` sheets slide and centered dialogs fade (`useModalAnimation()`). Under Reduce Motion both appear and leave in place (gorhom `ReduceMotion.Always`, `animationType` `"none"`). The preview shows the open, settled frame.

## Source

`apps/mobile/components/ui/sheet.tsx`, `components/ui/form-sheet.tsx`, `components/share-profile-sheet.tsx`, `components/notifications/notification-panel.tsx`, `components/highlight-viewer/pre-share-sheet.tsx`, `components/match-detail/highlight/highlight-feedback-sheet.tsx` (re-exports `FormSheet`), `components/layout/your-numbers-sheet.tsx`, `components/moderation/` (report, block, AI consent), `components/ui/search-select.tsx` (full-pane overlay), `components/arena/challenge-prompt-sheet.tsx` (`PROMPT_RADIUS`, `PROMPT_BACKDROP`).

## Web twin and parity

`apps/web/components/ui/sheet.tsx` (shadcn). Web modals use 8px (`rounded-lg`).

## Do and don't

- Do use a sheet as the default modal. Centred exceptions are documented (DESIGN.md, "Inputs and overlays"): blocking prompts (challenge prompt, start blocked, go-live location) and the read-only Compare Stats dialog.
- Do keep corners at 8px or less and no shadow.
- Don't stack two sheets.
- Don't let a sheet close by swipe or backdrop while its form is submitting.
- Don't copy the SearchSelect overlay's old red dismiss text (fixed on development, ships with the next OTA); a dismiss action is `ink-2`.
- Don't set a sheet's own `backgroundStyle`, `handleIndicatorStyle` or black backdrop literal; the guard test `__tests__/components/ui/modal-chrome-guard.test.ts` fails on it.
