import { useBlockData } from '../../../packages/game/src/hooks/useBlockData';
import { useGardenPackInventory } from '../../../packages/game/src/hooks/useGardenPackInventory';
import { GardenPackInventory } from '../../../packages/game/src/hud/GardenPackInventory';
import { InventoryHud } from '../../../packages/game/src/hud/InventoryHud';
import type { GardenPackInventoryPlacement } from '../../../packages/game/src/hud/ownedGardenPackInventory';
import { useBackpackOpenParam } from '../../../packages/game/src/useUrlState';

// Exercise legacy receipts without registering the pack tab in the game.
export function GardenPackInventoryFixture({
    packPlacement,
}: {
    packPlacement?: GardenPackInventoryPlacement;
}) {
    const [open, setOpen] = useBackpackOpenParam();
    const packs = useGardenPackInventory(open);
    const catalogue = useBlockData();
    if (!packs.visible) return <InventoryHud />;
    return (
        <InventoryHud
            extraTab={{
                value: 'gardenPacks',
                label: 'Paketi',
                count:
                    String(packs.purchases.length) +
                    (packs.hasNextPage ? '+' : ''),
                content: (
                    <GardenPackInventory
                        inventory={packs}
                        blockData={catalogue.data}
                        catalogue={catalogue}
                        placement={packPlacement}
                        previewLayouts
                        onPlaced={() => setOpen(false)}
                    />
                ),
            }}
        />
    );
}
