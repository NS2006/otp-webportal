# BLUE3 UI kit (Blibli design system)

This folder holds the React version of Blibli's **BLUE3** design system used by the OTP Web Portal.
BLUE3 itself is Vue-only (https://blue.blibli.com/blue3/components); these components copy its look and behaviour.

- Tokens: `src/styles/blue-tokens.css` (values from the live BLUE3 docs, December 2026)
- Tailwind names for those tokens: `@theme` block in `src/index.css`
- Component styles: `blue-components.css` (BEM: `blue-<component>__<part>--<modifier>`)

```tsx
import { BlueButton, BlueCard, BlueTextField } from '../components/blue';
```

## Foundations

| Topic | Rule |
|---|---|
| Font | `Blibli, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif` — already set on `body` |
| Weights | Only **500** (`font-medium`) and **600** (`font-semibold`). Never `font-bold` / `font-extrabold` / `font-black` |
| Base size | 14px / 18px (`text-body-2`) |
| Brand colour | Blibli blue `#0072ff` (`bg-brand`); links and blue text use `text-info` (`#006dea`) |
| Page canvas | `bg-surface-medium` (`#f1f2f2`); content sits on white cards |
| Radius | badge/checkbox 4px (`rounded-sm`), field/table/banner/chip 8px (`rounded-lg`), card/modal 16px (`rounded-2xl`), buttons & pagination pill (`rounded-full`) |
| Borders | Default `border-line` (`#c8cbcd`), dividers `border-line-medium` (`#e1e3e4`) |
| Shadow | Flat by default. `shadow-blu` only for floating things (dropdowns, popovers) |

### Type scale (Tailwind classes)

| Class | Size / line height / weight | Use for |
|---|---|---|
| `text-headline-3` | 24 / 28 / 600 | Page title |
| `text-title-1` | 20 / 24 / 600 | Modal title, big numbers |
| `text-title-2` | 18 / 24 / 600 | Card / section title |
| `text-subtitle-1` | 16 / 20 / 600 | Item titles in lists |
| `text-subtitle-2` | 14 / 18 / 600 | Emphasised body text, table cell titles |
| `text-body-1` | 16 / 20 / 500 | Large body text |
| `text-body-2` | 14 / 18 / 500 | Default body text |
| `text-label` | 12 / 16 / 600 | Small labels, overlines (no uppercase/tracking needed) |
| `text-caption-1` | 12 / 16 / 500 | Helper and meta text |

### Colour names (Tailwind)

| Purpose | Classes |
|---|---|
| Surfaces | `bg-surface` (white), `bg-surface-low` (`#f9f9fa`), `bg-surface-medium` (`#f1f2f2`), `bg-surface-high` (dark), `bg-surface-disabled` |
| Text | `text-ink` (high), `text-ink-medium` (body/secondary), `text-ink-low` (captions, placeholders), `text-ink-disabled`, `text-ink-inverted` |
| Icons | `text-icon` (neutral icons) |
| Borders | `border-line`, `border-line-medium`, `border-line-low` |
| Brand | `bg-brand`, `hover:bg-brand-hover`, `text-link` |
| Semantic | `info` / `success` / `alert` / `danger`, each with: `text-<name>` (text), `bg-<name>-high` / `-medium` (solid), `bg-<name>-low` / `-lowest` (tint), `border-<name>-border` / `-border-low` |
| Accents | `orange`, `tosca`, `sky` with `-high` and `-low` (only to tell categories apart, e.g. channels) |

## Components

| Component | Use | Key props |
|---|---|---|
| `BlueButton` | All text buttons | `prominence` primary/secondary/tertiary, `color` common/danger/inverted, `size` md(48)/sm(36)/xs(24), `icon`, `loading`, `fullWidth` |
| `BlueLinkButton` | Links and file downloads that look like a button (`<a>`) | Same as `BlueButton` (no `loading`), plus `href`, `download`, `target` |
| `BlueIconButton` | Icon-only buttons (close, row actions) | `icon`, `aria-label` (required), `tone` neutral/brand/danger, `size` |
| `BlueTextField` | Text, email, number, date inputs | `label`, `leadingIcon`, `trailing`, `error`, `helperText`, `fieldSize` md(48)/sm(40), `variant` filled/outline |
| `BlueSelect` | Native dropdowns | same as text field, `<option>` children |
| `BlueTextarea` | Multi-line text | same as text field |
| `BlueCheckbox` / `BlueSwitch` | Boolean inputs | native checkbox props + `label` |
| `BlueChip` | Quick filters, small toggles (e.g. ID / EN) | `selected`, `size` md/sm, `icon` |
| `BlueBadge` | Statuses, roles, channels | `color` blue/green/red/yellow/tosca/light-blue/gray, `prominence` (secondary = default tint), `dot`, `size` sm/md |
| `BlueCard` | Every content panel | `title`, `subtitle`, `actions`, `footer`, `flush` (no body padding, for tables), `compact` |
| `BlueBanner` | Inline info / warning / error messages | `variant` neutral/info/success/alert/danger, `title` |
| `BlueModal` | Dialogs | `open`, `onClose`, `title`, `size` sm(400)/md(600)/lg(800), `footer` |
| `BlueTabs` | Switching views | `items`, `activeKey`, `onChange` |
| `BluePagination` | Paged lists and tables | `current`, `totalPages`, `onChange` |
| `BlueSpinner` | Loading | `size` sm/md/lg, `label` |
| `BlueEmptyState` | No data | `icon`, `title`, `description`, `action` |
| `BlueAvatar` | User initials | `name`, `size` |

Tables use plain markup with classes: `<div className="blue-table-wrap"><table className="blue-table">…</table></div>`.
Sortable headers: `<button className="blue-table__sort">` (add `blue-table__sort--active` on the active column).

## Patterns

- **Page header**: `h1` with `text-headline-3 text-ink`, optional description `text-body-2 text-ink-medium mt-1`, actions on the right.
- **Toolbars & filters**: `fieldSize="sm"` fields, `size="sm"` buttons.
- **Forms in modals**: `fieldSize="md"` fields, stacked with `space-y-4`; actions in the modal `footer` — Cancel = `prominence="secondary"`, main action = primary (danger actions: `color="danger"`).
- **Table row actions**: `BlueButton size="xs" prominence="tertiary"` or `BlueIconButton size="xs"`.
- **Status**: `BlueBadge` with `dot` (green = active/success, gray = inactive, red = error, yellow = pending/warning, blue = info).
- **Loading**: centered `BlueSpinner` inside the area that is loading; buttons use `loading`.
- **Empty**: `BlueEmptyState` with a lucide icon (size 28).
- **Icons**: lucide-react, 16–20px, colour `text-icon` unless they carry meaning.

## Don't

- Don't use Tailwind's default palette (`emerald-*`, `slate-*`, `gray-*`, `red-*`, …) or raw hex colours — use the token classes above.
- Don't use `font-bold`, `font-extrabold`, `uppercase tracking-wider` labels, or heavy shadows (`shadow-lg`, `shadow-xl`).
- Don't build ad-hoc buttons, inputs, modals or badges when a `Blue*` component exists.
