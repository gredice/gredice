// Sandbox catalogue only. These names do not add offers to the public shop.
export function isWinterIce(name: string | undefined) {
    return name === 'WinterLakeIce' || name === 'WinterMagicIce';
}

export const winterTerrainNames = [
    'WinterLakeIce',
    'WinterSledTrack',
    'WinterSledTrackCurve',
    'WinterSledTrack_Angle',
    'WinterSnowSteps',
    'WinterCliff',
    'WinterMagicIce',
];

function preview<Name extends string>(
    name: Name,
    label: string,
    height: number,
    description: string,
) {
    const isTile =
        winterTerrainNames.includes(name) || name === 'WinterIceBricks';
    const width = isTile || name.startsWith('WinterSnowBorder') ? 1 : 0.9;
    const barrow = name === 'WinterWheelbarrow';
    return {
        name,
        information: {
            label,
            shortDescription: description,
            fullDescription: description,
        },
        attributes: {
            type: 'decoration',
            height,
            hitboxHeight: height,
            hitboxWidth: barrow ? 1.88 : width,
            hitboxDepth: barrow ? 0.8 : width,
            spanWidth: barrow ? 2 : 1,
            spanDepth: 1,
            stackable: isTile || name === 'WinterSteppingStones',
            placeableOnWater: false,
            nightOnlyPurchase: false,
        },
    };
}

export const winterCollection = [
    preview(
        'WinterSled',
        'Drvene sanjke',
        0.37,
        'Drvene letvice, crveni klizači i složena plava deka.',
    ),
    preview(
        'WinterSnowHare',
        'Snježni zec',
        1.04,
        'Zec od snijega sa šalom i nosom od mrkve.',
    ),
    preview(
        'WinterSnowFort',
        'Snježna utvrda',
        0.88,
        'Dvije snježne kule s lučnim ulazom i zastavicom.',
    ),
    preview(
        'WinterSkis',
        'Skije na stalku',
        1.25,
        'Plave skije naslonjene na drveni stalak.',
    ),
    preview(
        'WinterSnowballs',
        'Hrpa gruda',
        0.48,
        'Snježne grude složene uz prevrnutu kanticu.',
    ),
    preview(
        'WinterHollyPot',
        'Božikovina u tegli',
        0.69,
        'Božikovina s crvenim bobicama u glinenoj tegli.',
    ),
    preview(
        'WinterSnowdrops',
        'Visibabe',
        0.5,
        'Bijele visibabe proviruju iz snijega.',
    ),
    preview(
        'WinterColdFrame',
        'Zimsko klijalište',
        0.71,
        'Drveno klijalište s mladim sadnicama.',
    ),
    preview(
        'WinterBerryShrub',
        'Grm sa zimskim bobicama',
        0.76,
        'Gole grančice s narančastim bobicama.',
    ),
    preview(
        'WinterWheelbarrow',
        'Vrtna kolica s grančicama',
        0.9,
        'Kolica s grančicama jele, češerima i klupkom špage. Postavi ih na dva susjedna polja iste visine.',
    ),
    preview(
        'WinterIceLantern',
        'Ledeni fenjer',
        0.5,
        'Svijeća u ledenom fenjeru.',
    ),
    // Walkways keep the 0.1 metadata height that walkwayPlacement.ts corrects
    // against; the slabs themselves are 0.08 tall.
    preview(
        'WinterSteppingStones',
        'Ledena staza',
        0.1,
        'Kamene ploče s ledenim rubovima.',
    ),
    preview(
        'WinterSkates',
        'Klizaljke na panju',
        0.61,
        'Bijele klizaljke s crvenim vezicama.',
    ),
    preview('WinterIceSwan', 'Ledeni labud', 0.72, 'Labud isklesan od leda.'),
    preview(
        'WinterSnowBorder',
        'Snježni rubnjak',
        0.2,
        'Nizak nanos snijega za rub gredice.',
    ),
    preview(
        'WinterSnowBorderCurve',
        'Snježni rubnjak u zavoju',
        0.2,
        'Zavoj od snijega uz puteljak ili gredicu.',
    ),
    preview(
        'WinterFir',
        'Okićena jela u tegli',
        1.16,
        'Mala jela sa zlatnom zvijezdom i kuglicama u plavoj tegli.',
    ),
    preview(
        'WinterWheat',
        'Božićna pšenica',
        0.59,
        'Zelena pšenica povezana trobojnom vrpcom, s jabukom u sredini.',
    ),
    preview(
        'WinterAdventWreath',
        'Adventski vijenac',
        0.51,
        'Četiri svijeće među grančicama i češerima.',
    ),
    preview(
        'WinterGate',
        'Zimska vrtna vrata',
        0.66,
        'Drvena vrata s vijencem od grančica i zvončićima.',
    ),
    preview(
        'WinterLogReindeer',
        'Drveni sob',
        1.03,
        'Sob od drvenih oblica s crvenom mašnom.',
    ),
    preview(
        'WinterFrituleStall',
        'Kućica s fritulama',
        1.12,
        'Drvena kućica s papirnatim tuljcima punim fritula.',
    ),
    preview(
        'WinterLicitarStand',
        'Stalak s licitarima',
        0.91,
        'Crvena licitarska srca s bijelim ukrasima.',
    ),
    preview(
        'WinterCocoaTable',
        'Stol s vrućom čokoladom',
        0.88,
        'Plavi lončić, dvije šalice i tanjurić keksa.',
    ),
    preview(
        'WinterMandarins',
        'Košara s mandarinama',
        0.58,
        'Pletena košara s mandarinama i cimetom.',
    ),
    preview(
        'WinterPostbox',
        'Poštanski sandučić za pisma',
        1.09,
        'Crveni sandučić s kuvertom ispod snježne kape.',
    ),
    preview(
        'WinterLakeIce',
        'Jezerski led',
        0.4,
        'Spoji ledene ploče u klizalište. Čučni da usporiš.',
    ),
    preview(
        'WinterSledTrack',
        'Sanjkaška staza',
        0.4,
        'Tragovi sanjki na utabanom snijegu.',
    ),
    preview(
        'WinterSledTrackCurve',
        'Zavoj za sanjke',
        0.4,
        'Zaobljeni tragovi sanjki na snijegu.',
    ),
    preview(
        'WinterSledTrack_Angle',
        'Padina za sanjke',
        0.4,
        'Snježna nizbrdica s tragovima sanjki.',
    ),
    preview(
        'WinterSnowSteps',
        'Snježne stube',
        0.4,
        'Široke stube od utabanog snijega.',
    ),
    preview(
        'WinterIceBricks',
        'Ledene opeke',
        0.4,
        'Plave opeke s ledenim rubovima.',
    ),
    preview(
        'WinterCliff',
        'Snježna litica',
        0.4,
        'Snježni pokrov sa sigama na rubu litice.',
    ),
    preview(
        'WinterMagicIce',
        'Čarobni led',
        0.4,
        'Led tirkiznih i ljubičastih tonova spaja se s jezerskim ledom.',
    ),
    preview(
        'WinterHollowTree',
        'Stablo s dupljom',
        1.32,
        'Stablo s kratkom granom i dupljom.',
    ),
    preview(
        'WinterFox',
        'Lisica',
        0.46,
        'Lisica ostavlja otiske šapa u snijegu i sklupča se uz rub vrta.',
    ),
    preview(
        'WinterRobin',
        'Crvendać',
        0.27,
        'Ptičica narančastih prsa rado slijeće na hranilicu i božikovinu.',
    ),
    preview(
        'WinterOwl',
        'Šumska sova',
        0.36,
        'U sumrak potraži sovu na grani stabla s dupljom.',
    ),
    preview(
        'WinterRoeDeer',
        'Srna',
        0.84,
        'Ostavi slobodan prolaz uz borove za jutarnji posjet srne.',
    ),
    preview(
        'WinterStoat',
        'Hermelin',
        0.22,
        'Hermelin zimi pobijeli, a vrh repa ostaje taman. Voli se skrivati uz nanose snijega i palo deblo.',
    ),
    preview(
        'WinterWoodpecker',
        'Veliki djetlić',
        0.29,
        'Djetlić crvene kape skakuće po deblu i kucka kljunom po kori.',
    ),
    preview(
        'WinterReindeer',
        'Sob',
        1.22,
        'Znatiželjni sob sa zvoncem na ogrlici njuška poklone.',
    ),
    preview(
        'WinterPenguin',
        'Pingvin',
        0.67,
        'Spoji nekoliko ledenih ploča u ravnu stazu da pingvin može kliziti na trbuhu.',
    ),
];

export const winterCollectionNames = winterCollection.map(({ name }) => name);

export const winterAnimalNames = [
    'WinterFox',
    'WinterRobin',
    'WinterOwl',
    'WinterRoeDeer',
    'WinterStoat',
    'WinterWoodpecker',
    'WinterReindeer',
    'WinterPenguin',
] as const satisfies readonly (typeof winterCollectionNames)[number][];

const previewsByName = new Map<string, (typeof winterCollection)[number]>(
    winterCollection.map((item) => [item.name, item]),
);

export function getWinterPreview(name: string) {
    return previewsByName.get(name);
}
