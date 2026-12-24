import { useDeferredSceneDetails } from '../../../packages/game/src/hooks/useDeferredSceneDetails';

/** Holds what a garden draws after its first frames. */
export function DeferredSceneDetailsFixture() {
    const renderDetails = useDeferredSceneDetails(true);

    return (
        <div>{renderDetails && <div data-testid="details">Životinje</div>}</div>
    );
}
