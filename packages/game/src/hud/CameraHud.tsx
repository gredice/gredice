import { useGameState } from '../useGameState';
import { HudControlButton } from './components/HudControlButton';
import { RotateArrowIcon } from './components/RotateArrowIcon';

export function CameraHud() {
    const worldRotate = useGameState((state) => state.worldRotate);
    return (
        <div className="flex items-center gap-2.5">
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
        </div>
    );
}
