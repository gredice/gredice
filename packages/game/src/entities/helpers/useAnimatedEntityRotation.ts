import { useState } from 'react';
import { useSpring } from '../../scene/sceneSpring';

const rotationConfig = {
    mass: 0.1,
    tension: 200,
    friction: 10,
};

// The menu wraps 4 turns back to 1. Pick the equivalent angle nearest the
// previous target so that the next turn goes from 360° to 450°, even if
// the previous animation is still running.
function useRotationTarget(rotation: number) {
    const [previous, setPrevious] = useState(rotation);
    const turns = rotation + 4 * Math.round((previous - rotation) / 4);
    if (!Object.is(previous, turns)) setPrevious(turns);
    return turns * (Math.PI / 2);
}

// Bind rotation-y directly to a scene spring. A derived .to() value needs
// react-spring's global frame loop and can stop partway through a turn.
export function useAnimatedEntityYaw(rotation: number) {
    const yaw = useRotationTarget(rotation);
    return useSpring({
        initial: { yaw },
        config: rotationConfig,
        yaw,
    }).yaw;
}

export function useAnimatedEntityRotation(rotation: number) {
    const angles = [0, useRotationTarget(rotation), 0];
    const spring = useSpring({
        initial: { rotation: angles },
        config: rotationConfig,
        rotation: angles,
    });

    return [spring.rotation];
}
