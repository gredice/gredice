import { useState } from 'react';
import { useGameState } from '../useGameState';
import { HudControlButton } from './components/HudControlButton';
import { RotateArrowIcon } from './components/RotateArrowIcon';

/**
 * The two rotate buttons, laid out by the HUD row they stand in. Each press
 * turns its arrow once with the garden.
 */
export function CameraHud() {
    const worldRotate = useGameState((state) => state.worldRotate);
    const [spins, setSpins] = useState({ left: 0, right: 0 });
    return (
        <>
            <HudControlButton
                icon={<RotateArrowIcon direction="left" spins={spins.left} />}
                label="Okreni lijevo"
                onClick={() => {
                    worldRotate('ccw');
                    setSpins((current) => ({
                        ...current,
                        left: current.left + 1,
                    }));
                }}
            />
            <HudControlButton
                icon={<RotateArrowIcon direction="right" spins={spins.right} />}
                label="Okreni desno"
                onClick={() => {
                    worldRotate('cw');
                    setSpins((current) => ({
                        ...current,
                        right: current.right + 1,
                    }));
                }}
            />
        </>
    );
}
