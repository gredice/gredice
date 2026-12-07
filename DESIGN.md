# Design Guide

Use this guide for visual and interaction design decisions.

## Product surfaces

- `www`: polished public marketing and commerce pages. The product, offer, plant, operation, or place should be visible and inspectable early.
- `garden`: immersive customer experience. Favor tactile interaction, clear garden state, readable HUDs, and smooth responsive behavior. The 3D scene follows [GAME_ART.md](./GAME_ART.md), and the HUD and other in-game interface follow [GAME_UI.md](./GAME_UI.md).
- `farm`: operational interface. Favor dense, calm layouts for repeated farm work.
- `app`: internal admin interface. Favor scannable tables, filters, forms, status indicators, and predictable navigation.
- `storybook`: documentation surface. Favor isolated examples, states, variants, and clear component names.

## Visual standards

- Follow the app's existing Tailwind, typography, spacing, and component patterns before introducing new visual language.
- Reuse `@gredice/ui`, established `@gredice/*` primitives, and app-owned components first.
- Avoid decorative layouts that reduce task clarity in admin and farm tools.
- Use cards for repeated items, modals, and genuinely framed tools. Do not nest cards inside cards.
- Keep repeated operational views compact and aligned. Avoid oversized hero-style typography inside panels, tables, cards, and sidebars.
- Avoid one-note palettes. Use the existing app palette and status colors rather than building an entire view from one hue family.
- Make loading, empty, error, disabled, and success states part of the design, not afterthoughts.

## Interaction standards

- Use icons for common tool actions when an established icon exists.
- Within a tab group, keep icon treatment consistent. If one tab uses illustrated game artwork, use matching artwork for every icon-bearing tab in that group.
- Use segmented controls for modes, toggles or checkboxes for binary settings, sliders or numeric inputs for numbers, menus for option sets, and tabs for sibling views.
- Text in controls must fit at mobile and desktop widths.
- On public `www` pages, fields placed on a tinted or gray surface use the neutral `bg-card` surface, not `bg-background`, which follows the sky hue and reads as blue.
- On public `www` pages the sky layers paint over a solid `bg-background` root (`html[data-public-environment="on"]` in `packages/ui/src/utilities.css`), so axe resolves the theme background behind text instead of white. Keep that root colour when changing the sky.
- Layout dimensions should be stable for boards, grids, toolbars, counters, and tiles so hover states and dynamic labels do not shift the interface.
- Do not expose instructions about how the UI works as permanent page copy when the control can be made self-evident.

## Responsive behavior

- Verify dense app views at mobile, tablet, and desktop breakpoints when touched.
- Public pages must keep the first viewport meaningful on mobile and desktop.
- Game and canvas views must avoid blank, clipped, or unclickable primary content.
- Avoid viewport-width font scaling. Use responsive layout constraints instead.
- The `/pozadine` wallpaper studio (`WallpaperStudioLayout`) is two columns from `lg`: page header and settings on the left, the preview with its download actions on the right, sticky while the viewport is at least `40rem` tall. Below `lg` it stacks header, settings, preview. States without a preview (sign-in, loading, no garden) take the right column, and the preview is at most `70vh` tall for every size.

## Storybook expectations

- New reusable UI components need stories under `apps/storybook/stories`.
- Stories should cover the meaningful states: default, loading, empty, disabled, error, long content, and any important variants.
- Keep stories close to real product usage rather than synthetic decoration.
- New `@gredice/ui` components and meaningful variants should also be added to the most relevant Storybook showcase page, such as dashboard, public content, garden workspace, or account/state demos.
