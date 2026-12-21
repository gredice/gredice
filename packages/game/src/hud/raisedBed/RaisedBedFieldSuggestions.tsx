import { Typography } from '@gredice/ui/Typography';
import { useQueryClient } from '@tanstack/react-query';
import {
    type CSSProperties,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import {
    type CurrentGarden,
    useCurrentGardenQuery,
} from '../../hooks/useCurrentGarden';
import { useAllSortsQueryOptions } from '../../hooks/usePlantSorts';
import { usePreviewWriteNotice } from '../../hooks/usePreviewWriteNotice';
import { useSetShoppingCartItem } from '../../hooks/useSetShoppingCartItem';
import {
    type ShoppingCartData,
    useShoppingCart,
    useShoppingCartQueryKey,
} from '../../hooks/useShoppingCart';
import { useSnapshotTime } from '../../hooks/useSnapshotTime';
import { isRaisedBedAbandoned } from '../../raisedBedConstants';
import { ButtonGreen } from '../../shared-ui/ButtonGreen';
import { GamePresence } from '../../shared-ui/game-motion';
import {
    countRaisedBedOccupiedFields,
    findRaisedBedOccupiedField,
} from '../../utils/raisedBedFields';
import { RaisedBedCard } from './RaisedBedCard';
import { RaisedBedDialogNotice } from './shared/RaisedBedDialogNotice';

type QuickSeedType = 'spring' | 'summer' | 'fall' | 'winter' | 'salad';

const quickSeedOptions: Record<
    QuickSeedType,
    {
        label: string;
        emoji: string;
        layout: number[]; // Plant sort IDs (18 per raised bed: 2 blocks × 9 fields)
        type: 'seasonal' | 'standard';
    }
> = {
    spring: {
        label: 'Proljetni mix',
        emoji: '🌱',
        layout: [
            // Block 1
            209, // Rotkvica saxa 2
            215, // Rukola coltivata
            230, // Mrkva nantes
            222, // Cikla bikor
            349, // Blitva bright lights
            294, // Koraba delikates weiser
            435, // Kopar
            450, // Rotkvica Cherry Belle
            204, // Mrkva žuta Ljubljansko rumeno
            // Block 2
            207, // Blitva lisnata erbette
            427, // Repa Postrna repa Tonda
            458, // Bosiljak Bazilika
            441, // Vlasac Drobnjak Welta
            213, // Peršin lisnati
            221, // Mrkva flakkee
            456, // Origano
            296, // Repa namenia
            351, // Bosiljak italiano classico
        ],
        type: 'seasonal',
    },
    summer: {
        label: 'Ljetni mix',
        emoji: '☀️',
        layout: [
            // Block 1
            222, // Cikla bikor
            206, // Rajčica saint pierre
            349, // Blitva bright lights
            215, // Rukola coltivata
            294, // Koraba delikates weiser
            410, // Grah mahunar niski Sunray
            233, // Tikvica diamant F1
            209, // Rotkvica saxa 2
            450, // Rotkvica Cherry Belle
            // Block 2
            353, // Brokula gea F1
            292, // Matovilac verte de cambrai
            377, // Raštika lisnati kelj
            205, // Blitva srebrnolisna
            230, // Mrkva nantes
            438, // Ljupčac
            414, // Rotkvica crna zimska
            427, // Repa Postrna repa Tonda
            284, // Špinat matador
        ],
        type: 'seasonal',
    },
    fall: {
        label: 'Jesenski mix',
        emoji: '🍂',
        layout: [
            // Block 1
            372, // Češnjak Messidrome
            355, // Salata zimska nansen's noordpool
            284, // Špinat matador
            450, // Rotkvica Cherry Belle
            292, // Matovilac verte de cambrai
            215, // Rukola coltivata
            357, // Salata vegorka
            209, // Rotkvica saxa 2
            414, // Rotkvica crna zimska
            // Block 2
            228, // Salata puterica nansen
            234, // Endivija dječja glava
            284, // Špinat matador
            229, // Salata ljubljanska ledenka
            227, // Endivija eskariol žuta
            349, // Blitva bright lights
            235, // Salata puterica atrakcija
            292, // Matovilac verte de cambrai
            372, // Češnjak Messidrome
        ],
        type: 'seasonal',
    },
    winter: {
        label: 'Zimski mix',
        emoji: '❄️',
        layout: [
            // Block 1
            372, // Češnjak Messidrome
            284, // Špinat matador
            377, // Raštika lisnati kelj
            292, // Matovilac verte de cambrai
            355, // Salata zimska nansen's noordpool
            414, // Rotkvica crna zimska
            278, // Kelj vertus 2
            349, // Blitva bright lights
            284, // Špinat matador
            // Block 2
            372, // Češnjak Messidrome
            377, // Raštika lisnati kelj
            292, // Matovilac verte de cambrai
            284, // Špinat matador
            355, // Salata zimska nansen's noordpool
            278, // Kelj vertus 2
            349, // Blitva bright lights
            414, // Rotkvica crna zimska
            207, // Blitva lisnata erbette
        ],
        type: 'seasonal',
    },
    salad: {
        label: 'Salata mix',
        emoji: '🥗',
        layout: [
            // Block 1
            229, // Salata ljubljanska ledenka
            215, // Rukola coltivata
            209, // Rotkvica saxa 2
            234, // Endivija dječja glava
            228, // Salata puterica nansen
            227, // Endivija eskariol žuta
            357, // Salata vegorka
            355, // Salata zimska nansen's noordpool
            235, // Salata puterica atrakcija
            // Block 2
            292, // Matovilac verte de cambrai
            450, // Rotkvica Cherry Belle
            230, // Mrkva nantes
            276, // Komorač dragon F1
            221, // Mrkva flakkee
            204, // Mrkva žuta Ljubljansko rumeno
            213, // Peršin lisnati
            214, // Luk vlasac erba cipollina
            299, // Kupus kineski michihili
        ],
        type: 'standard',
    },
};

// A 44 px round touch target on phones, a labelled button from tablets up.
const quickSowingButtonClassName = 'size-11 md:size-auto';

function getSeasonForDate(date: Date | null): QuickSeedType {
    if (!date || Number.isNaN(date.getTime())) {
        return 'spring';
    }

    const year = date.getUTCFullYear();
    const day = Date.UTC(year, date.getUTCMonth(), date.getUTCDate());

    const springStart = Date.UTC(year, 2, 20);
    if (day < springStart) {
        return 'winter';
    }

    const summerStart = Date.UTC(year, 5, 21);
    if (day < summerStart) {
        return 'spring';
    }

    const fallStart = Date.UTC(year, 8, 22);
    if (day < fallStart) {
        return 'summer';
    }

    const winterStart = Date.UTC(year, 11, 21);
    if (day < winterStart) {
        return 'fall';
    }

    return 'winter';
}

const quickSowingPresenceStyle: CSSProperties & Record<string, string> = {
    '--motion-origin': '0 1.5rem',
};

export function RaisedBedFieldSuggestions({
    active = true,
    gardenId,
    raisedBedId,
}: {
    /**
     * False while the bed's HUD is leaving: the card is still drawn, but a
     * pick still waiting for its data must not fill the cart any more.
     */
    active?: boolean;
    gardenId: number;
    raisedBedId: number;
}) {
    const { blockPreviewWrite, isLocalHudPreview, notice } =
        usePreviewWriteNotice();
    const {
        gardenQueryKey,
        query: { data: currentGarden },
    } = useCurrentGardenQuery();
    const raisedBed = currentGarden?.raisedBeds.find(
        (bed) => bed.id === raisedBedId,
    );
    const { data: shoppingCart, isLoading: isLoadingShoppingCart } =
        useShoppingCart();
    const queryClient = useQueryClient();
    const sortsOptions = useAllSortsQueryOptions();
    const activeRequest = useRef<symbol | null>(null);
    const [busy, setBusy] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const selectedQuery = JSON.stringify(gardenQueryKey);
    // biome-ignore lint/correctness/useExhaustiveDependencies: switching query, garden or bed, or leaving the bed, cancels its pending selection.
    useLayoutEffect(() => {
        setBusy(false);
        setErrorMessage(null);
        return () => {
            activeRequest.current = null;
        };
    }, [active, gardenId, raisedBedId, selectedQuery, queryClient]);
    const setCartItem = useSetShoppingCartItem();
    const season = getSeasonForDate(useSnapshotTime());
    const hasRequiredData = Boolean(
        currentGarden && raisedBed && (shoppingCart || isLocalHudPreview),
    );
    const isRaisedBedValid = raisedBed?.isValid ?? false;

    // Check if there are already 18 plants in the cart or planted for this raised bed (2 blocks × 9 fields)
    const cartItems =
        shoppingCart?.items.filter(
            (item) => item.raisedBedId === raisedBedId,
        ) ?? [];
    const cartPlantItems = cartItems.filter(
        (item) => item.entityTypeName === 'plantSort' && item.status === 'new',
    );
    const plantedFieldsCount = raisedBed
        ? countRaisedBedOccupiedFields(raisedBed.fields)
        : 0;
    const cartPlantItemsCount = cartPlantItems.length;
    const isRaisedBedFull =
        isRaisedBedValid && plantedFieldsCount + cartPlantItemsCount >= 18;

    useEffect(() => {
        if (!hasRequiredData || !isRaisedBedValid || !isRaisedBedFull) return;

        console.debug('Skipping planting suggestions: raised bed is full', {
            raisedBedId,
            plantedFieldsCount,
            cartPlantItemsCount,
        });
    }, [
        cartPlantItemsCount,
        hasRequiredData,
        isRaisedBedFull,
        isRaisedBedValid,
        plantedFieldsCount,
        raisedBedId,
    ]);

    if (!hasRequiredData || !isRaisedBedValid) return null;

    // Get seasonal option and standard options
    const seasonalOption = quickSeedOptions[season];
    const standardOptions = Object.entries(quickSeedOptions).filter(
        ([_, option]) => option.type === 'standard',
    );

    if (!seasonalOption && standardOptions.length === 0) return null;

    async function handleQuickPick(type: QuickSeedType) {
        if (
            !active ||
            blockPreviewWrite() ||
            activeRequest.current ||
            currentGarden?.id !== gardenId
        )
            return;
        const request = Symbol();
        activeRequest.current = request;
        setBusy(true);
        setErrorMessage(null);
        try {
            const sorts = await queryClient.fetchQuery(sortsOptions);
            if (activeRequest.current !== request) return;
            const garden = queryClient.getQueryData<CurrentGarden | null>(
                gardenQueryKey,
            );
            const bed =
                garden?.id === gardenId
                    ? garden.raisedBeds.find(
                          (entry) => entry.id === raisedBedId,
                      )
                    : undefined;
            const cart = queryClient.getQueryData<ShoppingCartData | null>(
                useShoppingCartQueryKey,
            );
            if (!bed?.isValid || isRaisedBedAbandoned(bed.status) || !cart)
                return;
            const availableSortIds = new Set(
                sorts
                    .filter((sort) => sort.store?.availableInStore)
                    .map((sort) => sort.id),
            );
            const writes = quickSeedOptions[type].layout.flatMap(
                (sortId, index) => {
                    if (
                        !availableSortIds.has(sortId) ||
                        findRaisedBedOccupiedField(bed.fields, index) ||
                        cart.items.some(
                            (item) =>
                                item.raisedBedId === raisedBedId &&
                                item.positionIndex === index &&
                                item.entityTypeName === 'plantSort' &&
                                item.status === 'new',
                        )
                    )
                        return [];
                    return [
                        setCartItem.mutateAsync({
                            entityTypeName: 'plantSort',
                            entityId: sortId.toString(),
                            amount: 1,
                            gardenId,
                            raisedBedId,
                            positionIndex: index,
                        }),
                    ];
                },
            );
            const results = await Promise.allSettled(writes);
            if (
                activeRequest.current === request &&
                results.some((result) => result.status === 'rejected')
            ) {
                setErrorMessage(
                    'Neke biljke nisu dodane u košaricu. Pokušaj ponovo.',
                );
            }
        } catch {
            if (activeRequest.current === request) {
                setErrorMessage('Sorte nisu učitane. Pokušaj ponovo.');
            }
        } finally {
            if (activeRequest.current === request) {
                activeRequest.current = null;
                setBusy(false);
            }
        }
    }

    // When the last field is filled the card shrinks back into the side of
    // the bed it fills; it grows out again if a field is emptied.
    return (
        <GamePresence
            appear={false}
            motion="popCard"
            style={quickSowingPresenceStyle}
            visible={!isRaisedBedFull}
        >
            <RaisedBedCard
                data-quick-sowing-recommendations
                className="flex w-fit flex-col items-center gap-1 rounded-full px-2 py-2 md:w-auto md:self-stretch md:gap-2 md:rounded-[1.375rem] md:px-2 md:pb-4 md:pt-3"
            >
                <Typography
                    level="body2"
                    className="hidden text-primary md:block dark:text-lime-50"
                    noWrap
                >
                    Brzo sijanje
                </Typography>
                <div className="flex flex-col gap-2">
                    {/* Seasonal option */}
                    {seasonalOption && (
                        <ButtonGreen
                            variant="plain"
                            className={quickSowingButtonClassName}
                            shape="round-on-phones"
                            startDecorator={
                                <span className="text-xl">
                                    {seasonalOption.emoji}
                                </span>
                            }
                            onClick={() => handleQuickPick(season)}
                            loading={busy || isLoadingShoppingCart}
                        >
                            <span className="hidden md:block">
                                {seasonalOption.label}
                            </span>
                        </ButtonGreen>
                    )}

                    {/* Standard options */}
                    {standardOptions.map(([type, option]) => (
                        <ButtonGreen
                            key={type}
                            variant="plain"
                            className={quickSowingButtonClassName}
                            shape="round-on-phones"
                            startDecorator={
                                <span className="text-xl">{option.emoji}</span>
                            }
                            onClick={() =>
                                handleQuickPick(type as QuickSeedType)
                            }
                            loading={busy || isLoadingShoppingCart}
                        >
                            <span className="hidden md:block">
                                {option.label}
                            </span>
                        </ButtonGreen>
                    ))}
                </div>
                {errorMessage && (
                    <RaisedBedDialogNotice key={errorMessage}>
                        <Typography level="body3" role="alert">
                            {errorMessage}
                        </Typography>
                    </RaisedBedDialogNotice>
                )}
                {notice && (
                    <Typography level="body3" role="status">
                        {notice}
                    </Typography>
                )}
            </RaisedBedCard>
        </GamePresence>
    );
}
