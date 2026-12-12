import { useLayoutEffect, useMemo, useRef } from 'react';
import { type Group, MathUtils, Vector3 } from 'three';
import { useSnowContacts } from '../../audio/SnowContactsProvider';
import type { GameAssetName } from '../../data/models';
import { useSceneFrame } from '../../scene/SceneFrameProvider';
import {
    sceneFrameRates,
    useSceneTimeInvalidation,
} from '../../scene/SceneTime';
import { useGameState } from '../../useGameState';
import { useGameGLTF } from '../../utils/useGameGLTF';
import { useActorGroundingShadow } from '../animals/ActorGroundingShadows';
import {
    animateGardenAvatarRig,
    avatarModelScale,
    dampGardenAvatarAngle,
    prepareGardenAvatarModel,
} from './GardenAvatar';
import { resolveGardenAvatarAssetById } from './gardenAvatarAssets';
import type { GardenVisitorPresence } from './gardenVisitorPresence';
import { useGardenAvatarAsset } from './useGardenAvatarAsset';

const remotePositionDamping = 9;
const remoteRotationDamping = 12;

/** Another visitor, wearing their profile avatar once it has loaded. */
export function GardenVisitorAvatar({
    presence,
}: {
    presence: GardenVisitorPresence;
}) {
    const assetName = useGardenAvatarAsset(
        resolveGardenAvatarAssetById(presence.avatar),
    );
    return assetName ? (
        <GardenVisitorActor assetName={assetName} presence={presence} />
    ) : null;
}

function GardenVisitorActor({
    assetName,
    presence,
}: {
    assetName: GameAssetName;
    presence: GardenVisitorPresence;
}) {
    const gltf = useGameGLTF(assetName);
    const localView = useGameState((state) => state.gardenAvatarView);
    const actorRef = useRef<Group>(null);
    const targetPositionRef = useRef(new Vector3(...presence.position));
    const targetYawRef = useRef(presence.yaw);
    const targetMovingSpeedRef = useRef(presence.movingSpeed);
    const targetCrouchAmountRef = useRef(presence.crouchAmount);
    const targetHeadPitchRef = useRef(presence.headPitch);
    const targetGroundedRef = useRef(presence.grounded);
    const targetSeatedRef = useRef(presence.seated ?? false);
    const movingSpeedRef = useRef(presence.movingSpeed);
    const crouchAmountRef = useRef(presence.crouchAmount);
    const distanceWalkedRef = useRef(0);
    const model = useMemo(() => {
        const scene = gltf.scene.clone(true);
        return { ...prepareGardenAvatarModel(scene, assetName), scene };
    }, [assetName, gltf.scene]);
    const castsRealShadow = localView !== 'overview';
    const snowContacts = useSnowContacts();
    const actorId = `garden-visitor-${presence.id}`;
    const updateActorGroundingShadow = useActorGroundingShadow({
        id: actorId,
        primaryCasterCount: castsRealShadow ? model.primaryCasterCount : 0,
        species: 'avatar',
    });

    targetPositionRef.current.set(...presence.position);
    targetYawRef.current = presence.yaw;
    targetMovingSpeedRef.current = presence.movingSpeed;
    targetCrouchAmountRef.current = presence.crouchAmount;
    targetHeadPitchRef.current = presence.headPitch;
    targetGroundedRef.current = presence.grounded;
    targetSeatedRef.current = presence.seated ?? false;

    useSceneTimeInvalidation(
        'visitor-avatar',
        true,
        sceneFrameRates.interactive,
    );

    useLayoutEffect(() => {
        const actor = actorRef.current;
        if (actor) {
            actor.position.copy(targetPositionRef.current);
            actor.rotation.y = targetYawRef.current;
        }
    }, []);

    useLayoutEffect(() => {
        for (const mesh of model.meshes) {
            mesh.castShadow = castsRealShadow;
        }
    }, [castsRealShadow, model.meshes]);

    useLayoutEffect(
        () => () => {
            model.shadowOnlyMaterial.dispose();
        },
        [model.shadowOnlyMaterial],
    );

    useSceneFrame(({ elapsed: frameElapsed, gl }, frameDelta) => {
        const actor = actorRef.current;
        if (!actor) {
            return;
        }

        const delta = Math.min(frameDelta, 0.05);
        const previousX = actor.position.x;
        const previousZ = actor.position.z;
        actor.position.x = MathUtils.damp(
            actor.position.x,
            targetPositionRef.current.x,
            remotePositionDamping,
            delta,
        );
        actor.position.y = MathUtils.damp(
            actor.position.y,
            targetPositionRef.current.y,
            remotePositionDamping,
            delta,
        );
        actor.position.z = MathUtils.damp(
            actor.position.z,
            targetPositionRef.current.z,
            remotePositionDamping,
            delta,
        );
        actor.rotation.y = dampGardenAvatarAngle(
            actor.rotation.y,
            targetYawRef.current,
            remoteRotationDamping,
            delta,
        );

        const moved = Math.hypot(
            actor.position.x - previousX,
            actor.position.z - previousZ,
        );
        distanceWalkedRef.current += moved;
        movingSpeedRef.current = MathUtils.damp(
            movingSpeedRef.current,
            targetMovingSpeedRef.current,
            10,
            delta,
        );
        crouchAmountRef.current = MathUtils.damp(
            crouchAmountRef.current,
            targetCrouchAmountRef.current,
            12,
            delta,
        );
        snowContacts?.walk(
            actor,
            actorId,
            actor.position,
            frameElapsed,
            targetGroundedRef.current && !targetSeatedRef.current,
            actor.position.y,
        );
        animateGardenAvatarRig({
            crouchAmount: crouchAmountRef.current,
            delta,
            distanceWalked: distanceWalkedRef.current,
            elapsed: frameElapsed,
            grounded: targetGroundedRef.current,
            headPitch: targetHeadPitchRef.current,
            rig: model.rig,
            // As for the player: a seat or the boat takes the seated pose,
            // and the boat's speed never walks the legs.
            seated: targetSeatedRef.current,
            walkAmount: targetSeatedRef.current
                ? 0
                : MathUtils.clamp(movingSpeedRef.current / 2.15, 0, 1),
        });

        if (castsRealShadow) {
            gl.shadowMap.needsUpdate = true;
        }
        updateActorGroundingShadow?.({
            actorY: actor.position.y,
            receiverY: actor.position.y,
            visible: !castsRealShadow,
            x: actor.position.x,
            yaw: actor.rotation.y,
            z: actor.position.z,
        });
    });

    return (
        <group ref={actorRef}>
            <group scale={avatarModelScale}>
                <primitive object={model.scene} />
            </group>
        </group>
    );
}
