// Proposed catalogue rows. A box is on sale once its published directory row
// has a price; until then only the local sandbox offers it. What each box
// launches is defined in `packages/game/src/fireworkBoxes/fireworkBoxes.ts`.
function fireworkBoxItem<Name extends `FireworkBox${string}`>(
    name: Name,
    label: string,
    sunflowers: number,
    height: number,
    shortDescription: string,
    fireworks: string,
) {
    return {
        name,
        information: {
            label,
            shortDescription,
            fullDescription: `${fireworks} Dodirni kutiju da je upališ. Kad se vatromet ugasi, možeš je upaliti ponovno, koliko god puta želiš. Zauzima jedno polje i ostaje u vrtu kao ukras.`,
        },
        attributes: {
            type: 'decoration',
            height,
            hitboxHeight: height,
            hitboxWidth: 0.9,
            hitboxDepth: 0.9,
            spanWidth: 1,
            spanDepth: 1,
            stackable: false,
            placeableOnWater: false,
            nightOnlyPurchase: false,
        },
        sunflowers,
    };
}

export const fireworkBoxCollection = [
    fireworkBoxItem(
        'FireworkBoxPeony',
        'Vatromet Božur',
        100,
        0.92,
        'Crvena kutija s buketom zvjezdica, za velike okrugle cvjetove na nebu.',
        'Iz crvene kutije izlaze božuri, krizanteme s dugim repovima i zvjezdice koje trepere.',
    ),
    fireworkBoxItem(
        'FireworkBoxWillow',
        'Vatromet Vrba',
        100,
        0.91,
        'Visoka zelena kutija pod zlatnom vrbom.',
        'Iz visoke zelene kutije izlaze vrbe čije se grane polako spuštaju prema vrtu i palme s debelim granama od iskri.',
    ),
    fireworkBoxItem(
        'FireworkBoxRing',
        'Vatromet Prsten',
        100,
        0.8,
        'Okrugla plava kutija s planetom i zlatnim prstenom.',
        'Iz okrugle plave kutije izlaze svijetli prstenovi i Saturn: kugla od zvjezdica s prstenom oko sebe.',
    ),
    fireworkBoxItem(
        'FireworkBoxCrackle',
        'Vatromet Pucketavac',
        80,
        0.8,
        'Niska narančasta kutija sa šiljastim zvijezdama.',
        'Iz niske narančaste kutije izlaze iskre koje pucketaju dok se gase i zvijezde koje se na nebu razdvoje na četiri kraka.',
    ),
    fireworkBoxItem(
        'FireworkBoxGarden',
        'Vatromet Vrt',
        120,
        0.84,
        'Drvena kutija sa suncokretom koja crta vrt na nebu.',
        'Iz drvene kutije izlaze slike od zvjezdica: srce, suncokret, mrkva, rajčica i list.',
    ),
    fireworkBoxItem(
        'FireworkBoxFountain',
        'Vatromet Fontana',
        80,
        1.05,
        'Prugasti stožac iz kojeg prska fontana iskri.',
        'Iz prugastog stošca prska fontana iskri. Prate je kometi s dugim repom i snopovi zvjezdica koji polete ravno iz kutije.',
    ),
    fireworkBoxItem(
        'FireworkBoxFinale',
        'Vatromet Finale',
        160,
        1,
        'Ljubičasta kutija na dva kata sa zlatnom krunom, za kraj slavlja.',
        'Iz najveće kutije izlaze guste krune od iskri koje dugo vise na nebu i broj nove godine ispisan zvjezdicama. Upali je zadnju, za kraj slavlja.',
    ),
];

export const fireworkBoxNames = fireworkBoxCollection.map(({ name }) => name);

const boxesByName = new Map<string, (typeof fireworkBoxCollection)[number]>(
    fireworkBoxCollection.map((item) => [item.name, item]),
);

export function getFireworkBoxItem(name: string) {
    return boxesByName.get(name);
}
