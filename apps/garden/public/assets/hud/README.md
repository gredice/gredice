# HUD artwork

The autumn album motifs and camera rotation arrows are bundled from
`packages/game/src/hud/assets` so they also render in embedded gardens.
`action-confirm.webp` has a byte-identical copy there for the collected
motif in the autumn album. Update both copies together.

The tutorial clipboard and outlet seedling tag use rounded forms and matte
painted materials. Their image-generation prompts are recorded in
`tutorial-task-list.prompt.json` and `outlet-seedling-price-tag.prompt.json`.
The website's outlet mark at `apps/www/public/assets/outlet/seedling-price-tag.webp`
uses the same WebP bytes as the Garden tag.
The inventory backpack and shopping basket match the shared
`@gredice/ui/GameIcons` artwork byte-for-byte.

`pnpm --filter garden generate-playwright:tutorial-task-list-icon` renders the
older `FieldworkClipboard` model into Playwright's test output directory as
`tutorial-task-list-model-preview.png`. It remains available for model review
without overwriting the selected HUD artwork.

The block options artwork (`block-expand`, `block-rotate`, `block-recycle`,
`block-delete`, `block-move`, `action-confirm` and `action-cancel`) follows the
rounded forms and lighting in [GAME_ART.md](../../../../../GAME_ART.md). The
terrain icons use the game's grass lips and soil sides, and the compost crate
uses the raised bed's timber rails. Each WebP has its prompt and processing in
the `.prompt.json` of the same name. The game shows the artwork at 32, 40 and
56 px on candy medallions (`packages/game/src/blockOptions/BlockOptionsArt.tsx`).
