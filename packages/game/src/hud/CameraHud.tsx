import { useGameState } from '../useGameState';
import { HudControlButton } from './components/HudControlButton';
import { RotateArrowIcon } from './components/RotateArrowIcon';

/** The two rotate buttons, laid out by the HUD row they stand in. */
export function CameraHud() {
    const worldRotate = useGameState((state) => state.worldRotate);
    return (
        <>
            <HudControlButton
                icon={<RotateArrowIcon direction="left" />}
                label="Okreni lijevo"
                onClick={worldRotate.bind(null, 'ccw')}
            />
            <HudControlButton
                icon={<RotateArrowIcon direction="right" />}
                label="Okreni desno"
                onClick={worldRotate.bind(null, 'cw')}
            />
        </>
    );
}
