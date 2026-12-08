# Nocturne UI/UX redesign plan (v4)

Date: 2026-12-08. Reference: two images (3 productivity-app screens + a type/color sheet).
The reference is used for its **visual language only** — no names, logo or copy are taken from it.

Decisions made:
- Font: **Outfit** (free Google font, close to Gilroy). Gilroy needs a paid licence.
- Theme: **light is the default**; dark mode stays as a matching dark version. The 3 dark ground presets go away.
- **Remove** the accent and corner pickers. The palette is fixed.

---

## 1. What the reference does (analysis)

How it was analysed: REA can't analyse a design image. It only took inventory of the files. So the look was read
by eye, and the colors were sampled from the image pixels with ffmpeg.

| Trait | Reference | Nocturne today |
|---|---|---|
| Ground | Pure white screens. Content sits on white, not on cards. | Off-white `#f6f5f3`, or dark `#14151a` by default |
| Accent system | 3 fixed roles: **blue** = hero/data, **ink** = primary action, **lime** = highlight/active/"go" | One user-picked accent (blurple by default) |
| Headline type | Large (28–34), **regular weight**, tight leading, dark ink | ExtraBold 32 / Bold 23 |
| Body type | Light/regular 13–15, muted grey | Nunito Sans 14 |
| Shape | Big radii (cards ~20, tiles ~16), **full pills** for buttons, chips and calendar ranges | 16/12/8, plus a "Crisp" option |
| Depth | Almost flat. Separation comes from fills (lavender, very light grey), not shadows. | Shadow elevation on every card |
| Hero card | Saturated blue card with big decorative circles, a huge number, and a lime round arrow button in the corner | Plain cards |
| Stat tiles | Small tinted tiles: big number + muted label. Often in a horizontal scroll row. | StatCard (similar idea, different skin) |
| Primary CTA | Full-width **ink pill**, white label, optional lime circle with a chevron at the end | Inline Pressables, no shared Button |
| Chips | Pill filters. Selected = lime fill + ink text. Unselected = `#F6F6F6`. | Tag component |
| Calendar | Week rows with ranges as continuous pills (lime / blue / lavender), striped "blocked" days, dot legend | MonthGrid with day dots |
| Icon buttons | 40px circles: outlined (bell, back) or lime-filled (arrow, +) | IconBadge tiles in 5 tints |

### Sampled palette

| Role | Hex | Source |
|---|---|---|
| Blue (brand / hero / data) | `#365FF8` | palette swatch |
| Ink (primary action, text) | `#1D1C1E` | palette swatch |
| Lime (highlight / active) | `#D1FB58` | palette swatch |
| Lavender (secondary fill, ranges) | `#DAD9F4` | "Unfulfilled tasks" tile |
| Lavender strong (decoration) | `#B5B6FD` | logo mark |
| Tile tint (stat tiles) | `#EEF1FE` | overview stat tile |
| Chip / subtle fill | `#F6F6F6` | unselected chip |
| Muted text | `#7F7E80` (fails, see below) | body copy |
| Backdrop (presentation only) | `#D7F0FE` | not used in the app |

### Contrast (WCAG), and the rules that follow from it

| Pair | Ratio | Rule |
|---|---|---|
| white on blue | 5.06 | OK for text on hero cards |
| ink on lime | 14.27 | Lime always carries **ink** content |
| **lime on white** | **1.19** | **Never** use lime as text, an icon or a thin chart mark on white. Use it only as a fill, or on ink/blue. |
| muted `#7F7E80` on white | 4.04 | **Fails** body text. Darken to `#6B6A70` (≈5.3). |
| blue on ink | 3.35 | Dark mode needs a lighter blue (`#6E8BFF`) |
| ink on lavender | 12.3 | OK |

---

## 2. Token changes (`mobile/src/theme/tokens.ts`) — do this first, it restyles most of the app

The audit found **0 hardcoded hex values, font sizes or radii outside `src/theme/`**, and 86 files read the theme.
So swapping tokens moves the whole app at once, and the later phases are layout work, not color hunting.

**Light (default)**
```
bg #FFFFFF · surface #FFFFFF · surfaceMuted #F6F6F6 · tileTint #EEF1FE
text #1D1C1E · textMuted #6B6A70 · textFaint #A3A2A8 · divider rgba(29,28,30,.07)
brand #365FF8 · onBrand #FFFFFF · ink #1D1C1E · onInk #FFFFFF
highlight #D1FB58 · onHighlight #1D1C1E · lavender #DAD9F4 · lavenderStrong #B5B6FD
```
**Dark**
```
bg #121214 · surface #1D1C1E · surfaceMuted #26252A · tileTint #22243A
text #F2F2F4 · textMuted #A3A2A8 · divider rgba(255,255,255,.08)
brand #6E8BFF · onBrand #0E0F14 · ink #F2F2F4 (primary pill inverts to light) · onInk #1D1C1E
highlight #D1FB58 · onHighlight #1D1C1E · lavender #33335A · lavenderStrong #8C8EF0
```
- Status colors (positive / negative / tight) are kept for budget states, retuned in R7 against the new grounds. The reference has none.
- `accentRamp` becomes a **blue ramp** (100→900 around `#365FF8`). `neutral` gets re-hued toward the ink (less blue-grey).
- Radius: `lg 24 · md 16 · sm 12 · pill 9999`. Drop `cornerPresets`.
- Elevation: `sm` → **none** (flat; fills do the separating). Keep `md` only for floating things (tab bar, sheets, FAB).
- `tileLight` / `tileDark` (5 colorful tints) → shrink to the reference's 3 fills: tileTint, lavender, surfaceMuted.
- Charts: `sequential` = blue ramp, `categoricalSecondary` = lavenderStrong. Lime is allowed only as a **highlight bar on an ink/blue track**, or with an ink outline. Re-validate with the `dataviz` validator.

**Type (Outfit)**: `@expo-google-fonts/outfit` with weights 300, 400, 500, 600. Headlines go **lighter and bigger**:
```
display   34/38  Outfit 400  -0.02em     (screen hero: "Good morning, Devan")
bigNumber 40/44  Outfit 400  tabular     (hero card number)
title     26/30  Outfit 400  -0.01em     ("Calendar & Tasks" section heads)
heading   18/24  Outfit 500
cardTitle 15/20  Outfit 500
body      15/22  Outfit 300/400          (decide on device: 300 can look thin on Android)
label 13 · meta 12 · caption 11 — Outfit 400, textMuted
```

**Remove**: the accent picker, corner picker and ground presets (`settings.tsx`, `SettingsProvider`, `ThemeProvider`,
`accentOptions`, `darken`, `LIGHT_ACCENT_DARKEN_FACTOR`, `groundPresets`). The stored settings JSON keeps its old keys. Ignore them when reading. No migration is needed.
Change the default `mode` to `"light"`. People who already picked dark keep it.

---

## 3. Components (R1)

New (each is needed by 3 or more screens):
- **Button**: variants `primary` (ink pill), `brand` (blue pill), `secondary` (surfaceMuted pill), `ghost` (underlined link, like "See all").
  Sizes sm/md/lg, pressed/disabled/loading states, an optional trailing lime circle with a chevron (the "Let's get started" style).
  It replaces the CTA-style ad-hoc Pressables in 34 files. Row Pressables stay as they are.
- **IconButton**: 40px circle, variants `outline` (back, bell, calendar), `highlight` (lime + ink arrow/plus), `brand`.
- **HeroCard**: blue card with radius lg and 2 decorative circles (`react-native-svg`, already used by charts). It has a label, a big number, a sub-label and a corner IconButton.

Restyle (same API, new skin):
- `Card`: flat, radius lg, no shadow. Variants `plain` (white + hairline), `tint` (tileTint), `lavender`.
- `StatCard`: becomes the reference stat tile (big number in `bigNumber`, muted label). Optional corner arrow.
- `Tag`: becomes the **Chip**. Selected = lime fill, otherwise surfaceMuted, full pill.
- `ScreenHeader`: big regular-weight title, with right-side IconButtons (bell + avatar on Home).
- `AskBar`: ink pill ("+ Ask Nocturne" in the style of "Create new task").
- `FAB`: lime circle, ink plus icon.
- Tab bar (`(tabs)/_layout.tsx` + `TabButton`): white bar with a hairline top. The active tab gets an ink pill behind the icon and label, inactive tabs show a muted icon.
  *(The reference shows no tab bar. This choice is extrapolated from its CTA style. Swap it for a floating ink capsule if you prefer.)*
- `IconBadge` / `ShortcutTile`: icon tiles drop the 5 colors and use the 3 fills + an ink icon.
- `Meter`: add a **gauge** (half-arc) variant, like the "576 points" card. Used for the budget's used % of period.
- `MonthGrid`: range rendering. Consecutive days with the same state merge into one pill. Striped cells for "blocked". Dot legend.
- `ChatBubble` / `Composer` / `QuickChip`: user = ink bubble, assistant = surfaceMuted, chips = Chip.
- `BottomSheet`, `SearchBar`, `Skeleton`, `EmptyState`, `ErrorState`, `SwipeableRow`, `CollapsibleSection`, `ExpandableCard`: token pass only. Check the radius, fills and the lack of shadows.
- **Don't** wrap `Switch` or the native date pickers.

---

## 4. Layouts (relayout to match the reference)

Shared grid: 20px screen padding, 12px gap between tiles, 24px between sections. Each section heading is a `title`
(26, regular weight) with a right-aligned ghost "See all". Content sits directly on the white ground. Tinted fills only
mark hero cards, stat tiles and grouped rows.

### Home
```
┌───────────────────────────────┐
│ Good morning,          (🔔)(◉)│  display 34/regular · outline IconButton + avatar
│ Devan!                        │
│ ┌───────────────────────────┐ │
│ │      +  Ask Nocturne      │ │  ink pill, full width (opens Chat)
│ └───────────────────────────┘ │
│ Today                 See all │
│ (All)(Tasks)(Events)(Budget)→ │  chips, lime = selected, scrolls sideways
│ ┌───────────────────────────┐ │
│ │ Tasks done today      (↗) │ │  HeroCard (blue), SWIPEABLE pager:
│ │ 7 / 12                    │ │  tasks → safe-to-spend → next event
│ │ 5 left · next 14:00     ○●○│ │  page dots
│ └───────────────────────────┘ │
│ ┌────────────┐┌─────────────┐ │
│ │Reminders(↗)││Spent today(↗)│ │  2-up StatCards: lavender + plain
│ │ 3          ││ Rp 85k       │ │
│ └────────────┘└─────────────┘ │
│ Your tasks            (12)    │  title + count badge circle (like "Manage your projects (16)")
│  ○ Pay electricity   09:00    │  rows, no card per row
│  ○ Call bank         14:00    │
│ ┌ Quote of the day ─────────┐ │  tint card, quieter
│ └───────────────────────────┘ │
│ [Notes][Ideas][News][Brain]   │  shortcut tiles, 3 fills
└───────────────────────────────┘  tab bar
```

### Budget · Today
```
│ Budget          (⟳ synced)(⚙) │  sync pill + gear (existing)
│ (Today)(Plan)(Advisor)        │  segmented Chips, lime slider pill
│ ┌───────────────────────────┐ │
│ │ Safe to spend today   (↗) │ │  HeroCard blue: number counts up on change
│ │ Rp 214.000                │ │
│ │ 9 days to payday          │ │
│ └───────────────────────────┘ │
│ Overview statistics           │
│ [Rp 3.1jt  ][ 62%    ][ 4   ]→│  stat tiles (tileTint), sideways scroll with snap
│ [period left][used   ][alerts]│
│ ┌──── gauge ────────────────┐ │  half-arc Meter, "576 points" card style:
│ │     ◜‾‾‾‾◝   62% used     │ │  arc = used %, chip below "On track vs plan"
│ └───────────────────────────┘ │
│ Wallets               See all │  wrapping grid (existing), plain tiles
│ Recent                See all │  transaction rows
```

### Calendar
```
│ (‹)(📅) Mon, 8 Dec 2026       │  outline IconButtons
│ Your schedule                 │  display
│ (🔗)(G) synced with Google     │  source chips (honest: only Google)
│ [12 events][3h 20m][2 free d] │  stat tiles row
│ Calendar & tasks              │
│ (01 02 03 04 05) 06  07       │  week rows: consecutive same-state days
│  08 09 ▨ 11 (12 13 14)        │  merge into one pill; ▨ = all-day busy (stripes)
│ ● Important ● Routine ○ Tasks │  legend chips = tappable FILTERS
│ ── agenda for selected day ── │  DayAgenda rows
```

### Chat (and Budget Ask)
```
│ Nocturne                  (⋯) │
│        ┌──────────────────┐   │  user bubble: ink, white text, radius 20 (4 on tail corner)
│        │ how much did I...│   │
│ ┌─────────────────┐           │  assistant: surfaceMuted, ink text
│ │ You spent ...   │           │
│ (Budget today)(My tasks)(→)   │  quick chips (lime when pressed)
│ ┌──────────────────────(➤)┐   │  composer pill, lime send button
```

### Tab bar
White bar, hairline top. Five icons. The active tab shows an ink pill with a white icon and label. Inactive tabs show only a muted icon.
Height 64 + safe area. *(This is extrapolated, since the reference shows no tab bar.)*

## 5. Motion spec

Built with the existing `src/theme/motion.tsx` (PressableScale, useEntrance, AnimatedListItem, useCountUp), Reanimated 4
CSS transitions, gesture-handler and expo-haptics. No new dependencies. Every entry passes the frequency/purpose gate.

| Where | Motion | Purpose | Spec | Haptic |
|---|---|---|---|---|
| Every Button / IconButton / tile | scale 0.97 on press-in | feedback | CSS transition 120ms ease-out | none |
| List rows | background highlight, no scale | feedback | 100ms | none |
| **Tab switch** | **none** (pill appears instantly) | — | runs 100+/day, so not animated | selection |
| Chips / segmented (Today·Plan·Advisor, Home filter) | lime pill slides to the selected chip | spatial | absolute childless pill, 180ms `EASE_OUT` | selection |
| HeroCard pager (Home) | swipe between cards, follows the finger 1:1 | spatial | Gesture.Pan + spring `{400, 0.8, velocity}`, rubber-band at the ends | light on snap |
| Hero / stat numbers | count up from the old value to the new one, **only when the value changes** (not on every focus) | state | `useCountUp`, 600ms ease-in-out, tabular nums | none |
| Gauge arc | sweep from the old % to the new % | state | 600ms `EASE_IN_OUT` on the svg stroke offset | none |
| Home / Budget first paint | sections stagger in, **cold start only** | prevent jarring | `useEntrance`: translateY 8 + opacity, 40ms step, cap 6 | none |
| Calendar month change | swipe or arrows; grid slides 12px + crossfades in that direction | spatial | 220ms `EASE_OUT`; swipe uses a spring with velocity | selection |
| Calendar day select | selected cell scales 0.92→1, agenda reflows | state | 150ms; DayAgenda `itemLayoutAnimation` | selection |
| Chat new message | bubble rises 8px + fades | spatial | 200ms `EASE_OUT`, on the newest bubble only | none |
| Task / bill check | check draws, row fades to done (existing PaidCheck) | state | 200ms | success |
| All tasks done today | **delight**: hero card flips to "All done 🎉" state with lime fill | delight (rare) | 300ms crossfade + scale 0.97→1 | success |
| Sheets | existing BottomSheet / native formSheet | spatial | spring `{300, 0.8, velocity}` | light at detent |
| Pull to refresh | `RefreshControl` tinted blue | feedback | platform | none |
| Swipe rows | existing SwipeableRow | spatial | spring with velocity | light on commit |
| Screen push | native stack default | — | never hand-rolled | none |

Reduced motion: drop translate, scale, overshoot and the stagger. Keep crossfades, the count-up becomes an instant set, and the gauge and pill
jump straight to the new value. Ship this with each animation, not afterwards. Judge feel only on a release APK on your phone.

## 6. Improvements over the reference

1. **Contrast**: the reference's grey body text (4.0:1) is darkened to pass 4.5:1. Lime is never text or an icon on white.
2. **Never color alone**: calendar states use color **+ pattern** (stripes) **+ legend**. Budget states use color + a label.
3. **Dark mode**: designed to match, with a brighter blue for contrast on ink.
4. **Live hero card**: the reference's static card becomes a swipeable pager (tasks · money · next event).
5. **Legend = filters**: the calendar legend chips filter the grid. In the reference they're static.
6. **Real states**: skeletons shaped like the new layouts, plus empty and error states. No spinner flashes.
7. **Touch targets**: "See all", the small IconButtons and the chips get 44pt hit areas (the reference's links are tiny).
8. **Tabular numbers + count-up** on every money and stat value, so Rupiah amounts don't jitter.
9. **Haptics** on commits only, always paired with a visual.
10. **Dynamic type**: tiles and rows grow with the system text size instead of clipping (the reference clips "Successfu…").
11. **Thumb reach**: the lime FAB bottom-right on list screens. The Home CTA stays at the top as in the reference.

## 7. Other screens

| Screen | Change |
|---|---|
| **Home** `(tabs)/index.tsx` | Header "Good morning, Devan" in `display`, with bell + avatar IconButtons → AskBar as an ink pill → **"Today" chips** (All / Tasks / Events / Budget filter the stack below) → **HeroCard** (tasks done today, or budget left: pick one) → 2-up StatCards (lavender + plain) → tasks list (rows, not a card per row) → Budget/Reminder/Quote/Verse as quieter `tint` cards → shortcut tiles row. |
| **Budget · Today** `budget/index.tsx` | HeroCard = "safe to spend today" (blue) → horizontal **stat tile row** (period left, days to payday, % used) like "Overview statistics" → gauge Meter for the period → wallets grid as plain tiles → recent transactions → "See all" ghost link. |
| **Budget · Plan / Advisor** | Segmented control as **Chips** (Today · Plan · Advisor). Plan: category rows with a thin blue bar on a lavender track. Advisor: advice items as `tint` cards. Trends charts recolored. |
| Budget sub-screens (alerts, goals, profile, setup, sync, settings, category-patterns, transactions, insights, ask) | Token pass + Button/Chip swap. Forms: grouped rows on surfaceMuted, not a card per field. |
| **Calendar** | Header row: back/date IconButtons + "Mon, 12 Sep" in the style of the reference's third screen. Title "Your schedule". MonthGrid with range pills (lime = everyday/routine, blue = important, lavender = tentative, stripes = busy all day) + legend. DayAgenda below. |
| **Chat** + Budget Ask | New bubbles, lime quick chips, ink composer send button. |
| **More** | Shortcut grid → 2-column tiles in the 3 fills. |
| Notes / Ideas / News / Tasks / Reminders / Search / Brainstorm | Token pass. ListScreen header gets the big regular title. Filter chips → Chip. FAB → lime. |
| **Settings** | Remove the accent, corner and ground pickers. The mode toggle (Light / Dark) stays. |

---

## 8. Phases

Each phase includes the motion from §5 for its own screens.

| Phase | Scope | Size |
|---|---|---|
| **R0** | Tokens + Outfit + ThemeProvider/SettingsProvider cleanup + Settings pickers removed. Light becomes the default. | S, 1 commit. The biggest visual jump. |
| **R1** | New Button / IconButton / HeroCard (+pager) / Chip with sliding pill. Restyle Card, StatCard, ScreenHeader, AskBar, FAB, tab bar, IconBadge/ShortcutTile. Press feedback everywhere. | M |
| **R2** | Home relayout (§4) + hero pager + cold-start stagger | M |
| **R3** | Budget Today / Plan / Advisor relayout + gauge + count-ups + sub-screens | L |
| **R4** | Calendar relayout: MonthGrid ranges, stripes, legend filters, month swipe | M |
| **R5** | Chat + Ask bubbles, chips, composer | S |
| **R6** | Remaining list screens + More + Settings | S |
| **R7** | Polish: chart palette validation (`dataviz`), status colors retune, dark-mode pass, `break-ui` worst-case data, animation review on device, native-slop review, screenshot self-critique | M |

Each phase is one commit and can ship on its own, since R0 already makes everything consistent.

## 9. Risks and how to verify

- **No device on the VPS.** Screens can only be verified on your phone through an APK/EAS build, or on an EAS cloud simulator.
  Plan an APK after R1 and after R3 at least. Two earlier APKs are also still pending (1a82c96, 464d4fb).
- **Lime misuse** is the main way this look goes wrong. Rule: lime = fill only, always with ink on top. Grep for it in R7.
- **Outfit 300 on Android** can render thin. Compare 300 and 400 for body text on the device before committing.
- **Charts on light**: the current chart palette was validated only on dark grounds. R7 re-runs the validator on both.
- **Dark mode is designed, not sampled.** The reference has none, so dark values are a proposal. Review them on the device.
- Brand: none of the reference's name, logo or copy is used.

## 10. Implementation notes (2026-12-08, branch `ui-redesign-v4`)

One commit per phase: R0 89a060d · R1 3ffd426 · R2 c4b255f · R3 1d22ab6 · R4 65f319e · R5 e68a0ce · R6 406f028 · R7 (polish).

Verified: `tsc --noEmit`, `expo lint` (0 warnings), `expo export --platform android` all pass.
**Not verified on a device**, so feel, layout at real sizes, and dark mode still need a check on the phone.

Where the build differs from the plan above, and why:
- **Home chips** filter by section (All · Tasks · Money · Inspiration), not by date. Home only has today's data.
- **Hero pager** has 2 pages (tasks, safe to spend). Next event moved to the lavender stat tile so it isn't shown twice.
- **Calendar legend** is a key, not a set of filters. With one event source, filters would hide almost nothing. The "synced with" source chip was skipped.
- **Calendar**: event dots are removed (range pills show the days with events, and counts stay in the screen-reader label).
- **Chart second color** = the mode's text color (ink / near-white), not lavender. Blue and lavender merge under deutan/protan vision.
- **Status colors** (positive / negative / tight) and **faint text** were darkened to pass 4.5:1 on white. Dark faint was lightened.
- **Money heroes** use the 32px display size, not 44px hero. 8-digit Rupiah amounts overflow at 44px. Task counts keep 44px.
- **Haptics are opt-in** on PressableScale. They fire on commits (selection change, task done, page settle, sync), not on every press.
- **Chat**: removed the attach and voice icons, which had no handlers.
- **Dark mode**: the AskBar sparkle uses brand blue (lime on the light pill would be invisible).
- Outfit is imported per weight (5 of 9), which saves about 220KB.
