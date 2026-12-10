# Game avatar artwork

The collection contains 29 built-in choices: the original two farmers plus 27
new gardeners, animals and fantasy characters. The sunflower is the Gredice
mascot and is deliberately excluded from the selectable collection.

All portraits share the chunky 3D style of `GameIcons/assets/profile.webp`.
Transparent square images include padding to keep hats, ears, wings and
shoulders inside the circular avatar crop. Each optimized WebP is 512px square.
The original prompts are in `assets/prompts.json`; the new collection's prompts
and processing settings are in `assets/collection-prompts.json`.
The [Garden style refresh](assets/garden-art-refresh-prompts.json) records the
rounded portraits and their matching thumbnail exports.

## Saved choices and shared rendering

`avatarCatalog.ts` owns the stable IDs, Croatian labels, categories, profile URL
values and bundled artwork. `farmerAvatarUrls` retains the exact two legacy CDN
URLs. `resolveAvatarSource` maps registered URLs to bundled artwork at render
time; the CDN URL is a stable profile value, not a required network fetch.
Never save build-specific static asset URLs in user profiles. Unknown URLs and
custom images pass through unchanged.

`assets/thumbnails/` holds a 128px copy of each portrait (resized from the
512px original with `cwebp -q 82 -alpha_q 90 -m 6 -resize 128 128`). Add one
there whenever a portrait is added. `AvatarImage` renders built-in portraits
with a `srcSet` of both files, `sizes` from the avatar size (24, 36 or 48px)
and matching `width`/`height`, so compact avatars load the thumbnail and never
shift layout. When a class enlarges an avatar, pass `imageSizes` (for example
`"(min-width: 640px) 112px, 80px"` on public profiles) so the browser picks
the 512px file. Custom URLs render as given.

Both `Avatar` and `UserAvatar` use the resolver, so saved selections display in
Garden, WWW public profiles, Admin and Farm without a data migration. Initials,
profile links and achievement levels retain their existing behavior.

## Picker and previews

`AvatarSelectionMenu` retains its trigger and `onChange` contract and opens the
shared responsive Modal as a gallery. Pass the current `avatarUrl` to highlight
the saved choice. The picker groups portraits into gardeners, animals and
fantasy characters; selecting a portrait closes it and emits the stable URL.
Selecting `Prazno` emits `null` and restores initials. Existing game and Admin
profile mutations still handle persistence and error reporting.

Review `packages/ui/Data Display/UserAvatar` (Collection and Collection Dark)
for all portraits at compact sizes with level badges. The AvatarSelectionMenu
Gallery stories demonstrate selection, and the Garden workspace showcase shows
a representative set in context. Garden component tests cover all bundled
images, legacy/custom URLs, stable selection values, keyboard dismissal and
mobile selection inside the profile modal.
