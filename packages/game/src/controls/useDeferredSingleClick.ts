import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { areBlockInteractionsSuppressed } from './blockInteractionSuppression';
import { scheduleDeferredClick } from './deferredClick';
import { resolveInstancedDeferredSelectionClick } from './instancedBlockInteractionCore';

const defaultDelayMs = 340;

export function useDeferredSingleClick(
    callback: () => void,
    delayMs = defaultDelayMs,
) {
    const callbackRef = useRef(callback);
    const cancelRef = useRef<(() => void) | null>(null);

    callbackRef.current = callback;

    useEffect(() => {
        return () => {
            cancelRef.current?.();
        };
    }, []);

    return (event: ThreeEvent<MouseEvent>, prepare?: () => void) => {
        event.stopPropagation();

        cancelRef.current?.();
        cancelRef.current = null;

        if (event.nativeEvent.detail > 1 || areBlockInteractionsSuppressed()) {
            return;
        }

        cancelRef.current = scheduleDeferredClick(
            () => {
                cancelRef.current = null;
                if (!areBlockInteractionsSuppressed()) {
                    callbackRef.current();
                }
            },
            delayMs,
            prepare,
        );
    };
}

type DeferredSingleClickTargetLookup = {
    has: (targetKey: string) => boolean;
};

export function useDeferredSingleClickByTarget(
    callback: (targetKey: string) => void,
    validTargets: DeferredSingleClickTargetLookup,
    delayMs = defaultDelayMs,
) {
    const callbackRef = useRef(callback);
    const cancelByTargetKeyRef = useRef(new Map<string, () => void>());
    const validTargetsRef = useRef(validTargets);

    callbackRef.current = callback;
    validTargetsRef.current = validTargets;

    useEffect(() => {
        const cancelByTargetKey = cancelByTargetKeyRef.current;
        for (const [targetKey, cancel] of cancelByTargetKey) {
            if (validTargets.has(targetKey)) {
                continue;
            }

            cancel();
            cancelByTargetKey.delete(targetKey);
        }
    }, [validTargets]);

    useEffect(() => {
        const cancelByTargetKey = cancelByTargetKeyRef.current;
        return () => {
            for (const cancel of cancelByTargetKey.values()) {
                cancel();
            }
            cancelByTargetKey.clear();
        };
    }, []);

    return (
        targetKey: string,
        event: ThreeEvent<MouseEvent>,
        prepare?: () => void,
    ) => {
        event.stopPropagation();

        const cancelByTargetKey = cancelByTargetKeyRef.current;
        const suppressed = areBlockInteractionsSuppressed();
        const action = resolveInstancedDeferredSelectionClick({
            clickCount: event.nativeEvent.detail,
            pendingTargetKeys: new Set(cancelByTargetKey.keys()),
            suppressed,
            targetKey,
        });

        if (action.cancelPendingTarget) {
            cancelByTargetKey.get(targetKey)?.();
            cancelByTargetKey.delete(targetKey);
        }

        if (!action.shouldSchedule) {
            return;
        }

        const cancel = scheduleDeferredClick(
            () => {
                cancelByTargetKey.delete(targetKey);
                if (
                    !areBlockInteractionsSuppressed() &&
                    validTargetsRef.current.has(targetKey)
                ) {
                    callbackRef.current(targetKey);
                }
            },
            delayMs,
            prepare,
        );
        cancelByTargetKey.set(targetKey, cancel);
    };
}
