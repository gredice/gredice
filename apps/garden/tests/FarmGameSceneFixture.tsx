import {
    GardenLayoutViewer,
    type PublicGardenStack,
} from '@gredice/game/layout-viewer';
import {
    AppRouterContext,
    type AppRouterInstance,
} from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {
    PathnameContext,
    SearchParamsContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { useState } from 'react';

const nextNavigationRouter = {
    back: () => undefined,
    bfcacheId: 'garden-test',
    forward: () => undefined,
    prefetch: () => undefined,
    push: () => undefined,
    refresh: () => undefined,
    replace: () => undefined,
} satisfies AppRouterInstance;
const search = new URLSearchParams();
const initial: PublicGardenStack[] = [];
for (let x = -2; x <= 2; x++) {
    for (let y = -2; y <= 2; y++) {
        const blocks = [
            { id: `ground-${x},${y}`, name: 'Block_Grass', rotation: 0 },
        ];
        if (!x && !y)
            blocks.push({ id: 'bed-2', name: 'Raised_Bed', rotation: 0 });
        initial.push({ x, y, blocks });
    }
}
const numbers = new Map([['bed-2', '2']]);
const farm = { id: 8, name: 'Polje', lat: 45, lon: 16 };
const editor = {
    beds: [{ value: '2', label: 'Gredica 2 · prazna', empty: true }],
};

export function FarmGameSceneFixture() {
    const [stacks, setStacks] = useState(initial);
    const bed = stacks
        .flatMap((stack) => stack.blocks)
        .find((block) => block.id === 'bed-2');
    return (
        <div className="h-screen w-screen">
            <AppRouterContext.Provider value={nextNavigationRouter}>
                <PathnameContext.Provider value="/garden">
                    <SearchParamsContext.Provider value={search}>
                        <GardenLayoutViewer
                            farm={farm}
                            editor={editor}
                            stacks={stacks}
                            bedNumbers={numbers}
                            onChange={(next) => {
                                setStacks(
                                    next.map(({ position, blocks }) => ({
                                        x: position.x,
                                        y: position.z,
                                        blocks,
                                    })),
                                );
                                return true;
                            }}
                            onUnavailable={() => {
                                throw Error('Farm scene unavailable');
                            }}
                        />
                    </SearchParamsContext.Provider>
                </PathnameContext.Provider>
            </AppRouterContext.Provider>
            <output data-testid="farm-bed">
                {bed?.id}:{bed?.rotation}
            </output>
        </div>
    );
}
