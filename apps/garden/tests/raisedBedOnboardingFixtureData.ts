function plantSort({
    id,
    imageUrl,
    price = 2.99,
    plantName,
    sortName,
    companionPlantIds = [],
    sowing = [],
}: {
    id: number;
    imageUrl: string;
    price?: number;
    plantName: string;
    sortName: string;
    companionPlantIds?: number[];
    sowing?: { start: number; end: number }[];
}) {
    return {
        id,
        image: {
            cover: {
                url: imageUrl,
            },
        },
        information: {
            name: sortName,
            plant: {
                id: id + 10_000,
                calendar: { sowing },
                prices: { perPlant: price },
                relationships: {
                    companions: companionPlantIds.map((plantId) => ({
                        id: plantId,
                        name: 'Susjedna biljka',
                    })),
                },
                image: {
                    cover: {
                        url: imageUrl,
                    },
                },
                information: {
                    name: plantName,
                },
            },
        },
        store: {
            availableInStore: true,
        },
    };
}

export const onboardingSorts = [
    plantSort({
        id: 206,
        imageUrl:
            'https://cdn.gredice.com/entity-attributes/080d17b9-a04d-4e46-940a-a9be31efa20f-santpierre.png',
        plantName: 'Rajčica',
        sortName: 'Rajčica saint pierre',
        price: 3.99,
        sowing: [{ start: 3, end: 5 }],
    }),
    plantSort({
        id: 216,
        imageUrl:
            'https://cdn.gredice.com/entity-attributes/0f6230a4-ce8b-4a2a-accc-43c102dd910b-pepper-realistic-340.png',
        plantName: 'Paprika',
        sortName: 'Paprika crvena roga',
    }),
    plantSort({
        id: 226,
        imageUrl:
            'https://cdn.gredice.com/entity-attributes/4b222ee1-2411-485c-9732-aab8c7d4a204-tomato-realistic-340.png',
        plantName: 'Krastavac',
        sortName: 'Krastavac pariški kornišon',
        price: 1.99,
    }),
    plantSort({
        id: 230,
        imageUrl:
            'https://cdn.gredice.com/entity-attributes/1d7798f1-9596-4ae7-967a-dd083901463a-parsley-realistic-340.png',
        plantName: 'Mrkva',
        sortName: 'Mrkva nantes',
    }),
    plantSort({
        id: 284,
        imageUrl:
            'https://cdn.gredice.com/entity-attributes/4f63f71a-0b0e-439d-9d66-b69af0a2c316-fennel-realistic-340.png',
        plantName: 'Špinat',
        sortName: 'Špinat matador',
    }),
    plantSort({
        id: 357,
        imageUrl:
            'https://cdn.gredice.com/entity-attributes/0580c848-eda3-4084-9751-75e1ee020fc7-basil-realistic-340.png',
        plantName: 'Salata',
        sortName: 'Salata vegorka',
    }),
    plantSort({
        id: 373,
        imageUrl:
            'https://cdn.gredice.com/entity-attributes/1d7798f1-9596-4ae7-967a-dd083901463a-parsley-realistic-340.png',
        plantName: 'Luk',
        sortName: 'Luk Stuttgarter (lukovica)',
    }),
    plantSort({
        id: 353,
        imageUrl:
            'https://cdn.gredice.com/entity-attributes/4f63f71a-0b0e-439d-9d66-b69af0a2c316-fennel-realistic-340.png',
        plantName: 'Brokula',
        sortName: 'Brokula gea F1',
    }),
    plantSort({
        id: 501,
        imageUrl: '/test/basil.png',
        plantName: 'Bosiljak',
        sortName: 'Bosiljak zeleni',
        price: 1.99,
        companionPlantIds: [10_226],
    }),
    plantSort({
        id: 502,
        imageUrl: '/test/dill.png',
        plantName: 'Kopar',
        sortName: 'Kopar vrtni',
        price: 0.99,
        companionPlantIds: [10_226],
    }),
];
