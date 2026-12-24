import { useLayoutEffect, useState } from 'react';
import { GamePresence } from '../../../packages/game/src/shared-ui/game-motion';

/**
 * A loader over something that reports itself ready as soon as it is there,
 * and gone when it leaves, as the garden does to `GameSceneDynamic`.
 */
export function GameMotionLoaderFixture() {
    const [ready, setReady] = useState(false);
    useLayoutEffect(() => {
        setReady(true);
        return () => setReady(false);
    }, []);

    return (
        <div data-ready={ready} data-testid="garden">
            <GamePresence appear={false} motion="fade" visible={!ready}>
                <div data-testid="loader">Učitavanje vrta</div>
            </GamePresence>
        </div>
    );
}
