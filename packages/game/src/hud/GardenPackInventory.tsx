import type { BlockData } from '@gredice/client';
import type { useBlockData } from '../hooks/useBlockData';
import type { useGardenPackInventory } from '../hooks/useGardenPackInventory';
import { GameCandyButton } from '../shared-ui/game-pieces/GamePieces';
import { GardenPackInventoryPurchase } from './GardenPackInventoryPurchase';
import type { GardenPackInventoryPlacement } from './ownedGardenPackInventory';

export function GardenPackInventory({
    inventory,
    blockData,
    catalogue,
    placement,
    onPlaced,
    previewLayouts = false,
}: {
    inventory: ReturnType<typeof useGardenPackInventory>;
    blockData: BlockData[] | null | undefined;
    catalogue?: Pick<
        ReturnType<typeof useBlockData>,
        'isPending' | 'isError' | 'isFetching' | 'refetch'
    >;
    placement?: GardenPackInventoryPlacement;
    onPlaced: () => void;
    previewLayouts?: boolean;
}) {
    if (!inventory.visible) return null;
    const catalogueUnavailable = Boolean(
        catalogue && (catalogue.isPending || catalogue.isError || !blockData),
    );
    return (
        <div
            className="min-w-0 space-y-3"
            aria-busy={inventory.isFetching || catalogue?.isFetching}
        >
            {catalogue?.isPending && <p role="status">Učitavanje predmeta…</p>}
            {catalogue && catalogueUnavailable && !catalogue.isPending && (
                <div role="alert" className="space-y-2">
                    <p>
                        Predmete trenutačno nije moguće učitati. Pokušaj
                        ponovno.
                    </p>
                    <GameCandyButton
                        tone="cream"
                        disabled={catalogue.isFetching}
                        onClick={() => {
                            void catalogue.refetch();
                        }}
                    >
                        Osvježi predmete
                    </GameCandyButton>
                </div>
            )}
            {inventory.isPending && (
                <p role="status">Učitavanje mojih paketa…</p>
            )}
            {inventory.isError && (
                <div role="alert" className="space-y-2">
                    <p>
                        Pakete trenutačno nije moguće učitati. Pokušaj ponovno.
                    </p>
                    <GameCandyButton
                        tone="cream"
                        disabled={inventory.isFetching}
                        onClick={() => {
                            void inventory.refetch();
                        }}
                    >
                        Pokušaj ponovno
                    </GameCandyButton>
                </div>
            )}
            {!inventory.isPending &&
                !inventory.isError &&
                inventory.purchases.length === 0 && (
                    <p className="text-sm font-semibold text-muted-foreground">
                        Još nema preuzetih paketa.
                    </p>
                )}
            {inventory.purchases.map((pack) => (
                <GardenPackInventoryPurchase
                    key={pack.purchaseId}
                    pack={pack}
                    blockData={blockData}
                    catalogueUnavailable={catalogueUnavailable}
                    placement={placement}
                    onPlaced={onPlaced}
                    previewLayouts={previewLayouts}
                />
            ))}
            {inventory.purchases.length > 0 && (
                <GameCandyButton
                    tone="cream"
                    disabled={inventory.isFetching}
                    onClick={() => {
                        void inventory.refetch();
                    }}
                >
                    Osvježi pakete
                </GameCandyButton>
            )}
            {inventory.hasNextPage && (
                <GameCandyButton
                    tone="cream"
                    disabled={inventory.isFetching}
                    onClick={() => {
                        void inventory.fetchNextPage();
                    }}
                >
                    {inventory.isFetchingNextPage
                        ? 'Učitavanje…'
                        : 'Učitaj još paketa'}
                </GameCandyButton>
            )}
        </div>
    );
}
