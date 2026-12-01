import { GameGiftIcon } from '@gredice/ui/GameIcons';
import { useEffect, useRef, useState } from 'react';
import { useBlockData } from '../hooks/useBlockData';
import { useGardenPackCatalogue } from '../hooks/useGardenPackCatalogue';
import { useGardenPackPurchase } from '../hooks/useGardenPackPurchase';
import { GameModal } from '../shared-ui/game-modal';
import {
    GameCandyButton,
    GameMedallionButton,
} from '../shared-ui/game-pieces/GamePieces';
import { useBackpackOpenParam, useBackpackTabParam } from '../useUrlState';
import { GardenPackOfferCard } from './GardenPackOfferCard';
import { GardenPackPurchaseReview } from './GardenPackPurchaseReview';
import railStyles from './HudRail.module.css';

export function GardenPackStorefrontHud() {
    const [open, setOpen] = useState(false);
    const catalogue = useGardenPackCatalogue(open);
    const purchase = useGardenPackPurchase();
    const { data: blockData } = useBlockData();
    const [, setInventoryOpen] = useBackpackOpenParam();
    const [, setInventoryTab] = useBackpackTabParam();
    const openedReceipts = useRef(new Set<string>());
    const receiptId = purchase.session?.receipt?.purchaseId;
    useEffect(() => {
        if (!receiptId || openedReceipts.current.has(receiptId)) return;
        openedReceipts.current.add(receiptId);
        setOpen(false);
        void setInventoryTab('gardenPacks');
        void setInventoryOpen(true);
    }, [receiptId, setInventoryOpen, setInventoryTab]);
    if (!catalogue.context.eligible) return null;
    const review =
        purchase.session &&
        (purchase.session.offer ||
            purchase.session.command ||
            purchase.session.receipt);
    return (
        <GameModal
            open={open}
            onOpenChange={setOpen}
            title="Paketi za vrt"
            className={railStyles.panel}
            trigger={
                <GameMedallionButton
                    active={open}
                    icon={<GameGiftIcon />}
                    label="Paketi za vrt"
                    medallionClassName="md:size-14"
                    size="md"
                    tone="carrot"
                />
            }
        >
            <div className="min-w-0 space-y-4">
                <GameCandyButton
                    tone="cream"
                    onClick={() => {
                        setOpen(false);
                        void setInventoryTab('gardenPacks');
                        void setInventoryOpen(true);
                    }}
                >
                    Moji paketi
                </GameCandyButton>
                {review ? (
                    <GardenPackPurchaseReview
                        purchase={purchase}
                        blockData={blockData}
                        refresh={() => {
                            purchase.reset();
                            void catalogue.refetch();
                        }}
                        openInventory={() => {
                            setOpen(false);
                            void setInventoryTab('gardenPacks');
                            void setInventoryOpen(true);
                        }}
                    />
                ) : (
                    <>
                        {catalogue.isPending && (
                            <p
                                role="status"
                                className="font-semibold text-muted-foreground"
                            >
                                Učitavanje ponude paketa…
                            </p>
                        )}
                        {catalogue.isError && (
                            <div role="alert" className="space-y-2">
                                <p>
                                    Ponudu paketa trenutačno nije moguće
                                    učitati.
                                </p>
                                <GameCandyButton
                                    tone="cream"
                                    onClick={() => {
                                        void catalogue.refetch();
                                    }}
                                >
                                    Pokušaj ponovno
                                </GameCandyButton>
                            </div>
                        )}
                        {catalogue.data &&
                            catalogue.data.offers.length === 0 && (
                                <p>
                                    Trenutačno nema paketa u ponudi. Pojedinačni
                                    predmeti ostaju dostupni u trgovini.
                                </p>
                            )}
                        {catalogue.data?.offers.map((offer) => (
                            <GardenPackOfferCard
                                key={offer.productId}
                                offer={offer}
                                blockData={blockData}
                                onReview={() => purchase.review(offer)}
                            />
                        ))}
                    </>
                )}
            </div>
        </GameModal>
    );
}
