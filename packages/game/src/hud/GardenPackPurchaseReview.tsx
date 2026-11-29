import type { BlockData } from '@gredice/client';
import { GameSunflowerIcon } from '@gredice/ui/GameIcons';
import { cx } from '@gredice/ui/utils';
import type { useGardenPackPurchase } from '../hooks/useGardenPackPurchase';
import {
    GameCandyButton,
    gameChipClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { GardenPackOfferContents } from './GardenPackOfferContents';

export function GardenPackPurchaseReview({
    purchase,
    blockData,
    refresh,
    openInventory,
}: {
    purchase: ReturnType<typeof useGardenPackPurchase>;
    blockData: BlockData[] | null | undefined;
    refresh: () => void;
    openInventory: () => void;
}) {
    const { session } = purchase;
    if (!session || (!session.offer && !session.command && !session.receipt))
        return null;
    const price =
        session.command?.quote.chargedSunflowers ??
        session.offer?.quote.chargedSunflowers ??
        0;
    const shortage = !session.command && purchase.context.balance < price;
    if (session.receipt)
        return (
            <section className="space-y-3" aria-label="Potvrđena kupnja">
                <p role="status" className="font-bold">
                    Paket je kupljen. Predmeti su spremljeni u inventar.
                </p>
                <GameCandyButton tone="grass" onClick={openInventory}>
                    Otvori kupljeni paket
                </GameCandyButton>
                <p className="text-sm font-semibold text-muted-foreground">
                    Novi primjerak kupuje se zasebno i dodaje nove predmete.
                </p>
                <GameCandyButton tone="cream" onClick={purchase.reset}>
                    Kupiti još jedan primjerak
                </GameCandyButton>
            </section>
        );
    return (
        <section className="space-y-3 min-w-0" aria-label="Pregled kupnje">
            <h3 className="text-lg font-extrabold">
                {session.offer?.name.hr ?? 'Kupnja paketa čeka potvrdu'}
            </h3>
            {session.offer && (
                <GardenPackOfferContents
                    offer={session.offer}
                    blockData={blockData}
                />
            )}
            <p
                className={cx(
                    gameChipClassName,
                    'inline-flex items-center gap-1 px-2.5 py-0.5 text-sm',
                )}
            >
                Jedan primjerak: {price} suncokreta
                <GameSunflowerIcon aria-hidden className="size-4" />
            </p>
            <p className="text-sm font-semibold text-muted-foreground">
                Predmeti se spremaju u inventar za kasnije postavljanje. Svaka
                nova kupnja dodaje još jedan primjerak.
            </p>
            <p className="text-sm">
                Stanje: {purchase.context.balance} suncokreta
            </p>
            {shortage && <p role="status">Nedovoljno suncokreta.</p>}
            {session.error && <p role="alert">{session.error}</p>}
            {session.uncertain && (
                <p className="text-sm">
                    Provjera ponavlja isti zahtjev za kupnju; ne pokreće novu
                    kupnju.
                </p>
            )}
            <GameCandyButton
                disabled={purchase.isPending || shortage}
                tone="grass"
                onClick={() => {
                    void purchase.confirm();
                }}
            >
                {purchase.isPending
                    ? 'Provjera kupnje…'
                    : session.uncertain
                      ? 'Provjeri kupnju'
                      : session.command
                        ? 'Pokušaj ponovno'
                        : 'Potvrdi kupnju'}
            </GameCandyButton>
            {!session.uncertain && (
                <GameCandyButton
                    tone="cream"
                    disabled={purchase.isPending}
                    onClick={refresh}
                >
                    Osvježi ponudu
                </GameCandyButton>
            )}
        </section>
    );
}
