'use client';

import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { GameMedallion } from '../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../useGameState';

const joystickRadius = 42;

export function GardenAvatarJoystick() {
    const setMoveInput = useGameState(
        (state) => state.setGardenAvatarMoveInput,
    );
    const [knob, setKnob] = useState({ x: 0, y: 0 });
    const [held, setHeld] = useState(false);
    // Only the finger that grabbed the knob steers it: a second touch
    // neither moves it nor, lifted, lets go of the first one's drag.
    const ownerPointerRef = useRef<number | null>(null);

    useEffect(
        () => () => {
            setMoveInput({ forward: 0, right: 0 });
        },
        [setMoveInput],
    );

    const updatePosition = (event: PointerEvent<HTMLDivElement>) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const x = event.clientX - (bounds.left + bounds.width / 2);
        const y = event.clientY - (bounds.top + bounds.height / 2);
        const distance = Math.hypot(x, y);
        const scale = distance > joystickRadius ? joystickRadius / distance : 1;
        const constrainedX = x * scale;
        const constrainedY = y * scale;
        setKnob({ x: constrainedX, y: constrainedY });
        setMoveInput({
            forward: -constrainedY / joystickRadius,
            right: constrainedX / joystickRadius,
        });
    };

    const stopMoving = (event: PointerEvent<HTMLDivElement>) => {
        if (event.pointerId !== ownerPointerRef.current) {
            return;
        }
        ownerPointerRef.current = null;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
        }
        setHeld(false);
        setKnob({ x: 0, y: 0 });
        setMoveInput({ forward: 0, right: 0 });
    };

    return (
        <div
            aria-label="Upravljač za hodanje"
            className="pointer-events-auto relative size-28 touch-none rounded-full border-[3px] border-tertiary bg-background/70 shadow-[0_4px_0_hsl(var(--tertiary)),0_10px_24px_rgb(42_27_15/0.16)] backdrop-blur-sm"
            onPointerDown={(event) => {
                event.preventDefault();
                if (ownerPointerRef.current !== null) {
                    return;
                }
                ownerPointerRef.current = event.pointerId;
                event.currentTarget.setPointerCapture(event.pointerId);
                setHeld(true);
                updatePosition(event);
            }}
            onPointerMove={(event) => {
                if (event.pointerId === ownerPointerRef.current) {
                    updatePosition(event);
                }
            }}
            onPointerUp={stopMoving}
            onPointerCancel={stopMoving}
            onLostPointerCapture={stopMoving}
            role="application"
        >
            <div className="absolute inset-4 rounded-full border-2 border-dashed border-tertiary" />
            {/* The knob follows the finger at once and, let go, springs
                back to the middle. */}
            <div
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 motion-safe:transition-transform motion-safe:duration-180 motion-safe:ease-(--motion-ease-pop) data-[held=true]:transition-none"
                data-held={held}
                style={{
                    transform: `translate(${knob.x}px, ${knob.y}px)`,
                }}
            >
                <GameMedallion className="size-12" tone="grass">
                    <span className="size-5 rounded-full border-[3px] border-[#7bd03a]/70" />
                </GameMedallion>
            </div>
        </div>
    );
}
