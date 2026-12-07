import { useThree } from '@react-three/fiber';
import {
    type ComponentProps,
    startTransition,
    useEffect,
    useState,
} from 'react';
import { useSceneFrameReceiptSubscription } from '../../scene/SceneTime';
import { GroundBlockDecorations } from './GroundBlockDecorations';

const decorationFallbackMs = 1200;

export function DeferredGroundBlockDecorations(
    props: ComponentProps<typeof GroundBlockDecorations>,
) {
    const canvas = useThree((state) => state.gl.domElement);
    const subscribeFrame = useSceneFrameReceiptSubscription();
    const [ready, setReady] = useState(false);
    const hasStacks = Boolean(props.stacks?.length);

    useEffect(() => {
        if (!hasStacks || ready) return;

        let scheduled = false;
        const show = () => {
            if (scheduled) return;
            scheduled = true;
            startTransition(() => setReady(true));
        };
        const onFrame = () => {
            if (canvas.dataset.gardenSceneLifecycle === 'interaction-ready') {
                show();
            }
        };
        const stop = subscribeFrame(onFrame);
        // A missing model must not hold back the surrounding decorations indefinitely.
        const fallback = window.setTimeout(show, decorationFallbackMs);
        onFrame();

        return () => {
            stop();
            window.clearTimeout(fallback);
        };
    }, [canvas, hasStacks, ready, subscribeFrame]);

    return ready ? <GroundBlockDecorations {...props} /> : null;
}
