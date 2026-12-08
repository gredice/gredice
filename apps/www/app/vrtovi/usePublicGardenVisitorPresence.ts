'use client';

import type {
    GardenAvatarPresenceState,
    GardenVisitorPresence,
    GardenVisitorPresenceController,
} from '@gredice/game';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCurrentUser } from '../../hooks/useCurrentUser';

const visitorSessionStorageKey = 'gredice-public-garden-visitor-id';
const visitorCapabilitySessionStorageKey =
    'gredice-public-garden-visitor-capability';
const presenceRefreshMs = 500;
// The API rejects a faster sample (a cactus bounce can report about 20).
const maximumPresenceSpeed = 10;
const visitorIdPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

function isGardenVisitorPresence(
    value: unknown,
): value is GardenVisitorPresence {
    if (!isRecord(value)) {
        return false;
    }
    const position = value.position;
    return (
        (value.avatar === undefined || typeof value.avatar === 'string') &&
        (value.seated === undefined || typeof value.seated === 'boolean') &&
        typeof value.id === 'string' &&
        Array.isArray(position) &&
        position.length === 3 &&
        position.every(isFiniteNumber) &&
        isFiniteNumber(value.yaw) &&
        isFiniteNumber(value.movingSpeed) &&
        isFiniteNumber(value.crouchAmount) &&
        isFiniteNumber(value.headPitch) &&
        typeof value.grounded === 'boolean' &&
        (value.view === 'overview' ||
            value.view === 'third-person' ||
            value.view === 'first-person') &&
        isFiniteNumber(value.updatedAt)
    );
}

/**
 * Whether a 400 says the API does not know `avatar` or `seated`, as an API
 * from before avatar presence answers. Any other 400 is a bad sample.
 */
function rejectsLook(value: unknown) {
    return (
        isRecord(value) &&
        Array.isArray(value.error) &&
        value.error.some(
            (issue) =>
                isRecord(issue) &&
                issue.code === 'unrecognized_keys' &&
                Array.isArray(issue.keys) &&
                issue.keys.some((key) => key === 'avatar' || key === 'seated'),
        )
    );
}

function readVisitors(value: unknown) {
    if (!isRecord(value) || !Array.isArray(value.visitors)) {
        return [];
    }
    return value.visitors.filter(isGardenVisitorPresence);
}

function readVisitorCapability(value: unknown) {
    if (!isRecord(value)) {
        return null;
    }
    return typeof value.visitorCapability === 'string' &&
        visitorIdPattern.test(value.visitorCapability)
        ? value.visitorCapability
        : null;
}

function getVisitorIdentity() {
    const existing = window.sessionStorage.getItem(visitorSessionStorageKey);
    const visitorId =
        existing && visitorIdPattern.test(existing)
            ? existing
            : window.crypto.randomUUID();
    window.sessionStorage.setItem(visitorSessionStorageKey, visitorId);
    const storedCapability = window.sessionStorage.getItem(
        visitorCapabilitySessionStorageKey,
    );
    return {
        visitorCapability:
            storedCapability && visitorIdPattern.test(storedCapability)
                ? storedCapability
                : null,
        visitorId,
    };
}

export function usePublicGardenVisitorPresence(
    gardenId: number,
): GardenVisitorPresenceController {
    // The viewer dresses the local avatar from this profile, and presence
    // then shares that avatar with the other visitors.
    const { data: currentUser, isPending: currentUserPending } =
        useCurrentUser();
    const localAvatarUrl = currentUserPending
        ? undefined
        : (currentUser?.avatarUrl ?? null);
    const latestPresenceRef = useRef<GardenAvatarPresenceState | null>(null);
    const visitorCapabilityRef = useRef<string | null>(null);
    const [visitorId, setVisitorId] = useState<string | null>(null);
    const [visitors, setVisitors] = useState<GardenVisitorPresence[]>([]);

    const onLocalPresenceChange = useCallback(
        (presence: GardenAvatarPresenceState) => {
            latestPresenceRef.current = presence;
        },
        [],
    );

    useEffect(() => {
        const identity = getVisitorIdentity();
        visitorCapabilityRef.current = identity.visitorCapability;
        setVisitorId(identity.visitorId);
    }, []);

    useEffect(() => {
        if (!visitorId) {
            return;
        }

        const endpoint = `/api/gredice/api/gardens/${gardenId.toString()}/public/visitors`;
        const abortController = new AbortController();
        let active = true;
        let timeout: ReturnType<typeof setTimeout> | undefined;
        // An API from before avatar presence rejects `avatar` and `seated`
        // as unrecognized keys (400). Without them, for the rest of this
        // visit, the visitor still shares their position.
        let sendLook = true;

        const expireStaleVisitors = () => {
            const staleBefore = Date.now() - 15_000;
            setVisitors((current) =>
                current.filter((visitor) => visitor.updatedAt >= staleBefore),
            );
        };

        const schedule = (delay = presenceRefreshMs) => {
            timeout = setTimeout(() => void synchronize(), delay);
        };
        const synchronize = async () => {
            const presence = latestPresenceRef.current;
            if (!presence || document.hidden) {
                schedule(document.hidden ? 1_500 : 100);
                return;
            }

            const { avatar, seated, ...motion } = presence;
            const look =
                sendLook && (avatar !== undefined || seated !== undefined)
                    ? { avatar, seated }
                    : undefined;
            let retryNow = false;
            try {
                const response = await fetch(endpoint, {
                    body: JSON.stringify({
                        action: 'presence',
                        ...motion,
                        movingSpeed: Math.min(
                            motion.movingSpeed,
                            maximumPresenceSpeed,
                        ),
                        ...look,
                        visitorCapability:
                            visitorCapabilityRef.current ?? undefined,
                        visitorId,
                    }),
                    cache: 'no-store',
                    headers: { 'content-type': 'application/json' },
                    method: 'POST',
                    signal: abortController.signal,
                });
                if (response.ok) {
                    const body: unknown = await response.json();
                    if (active) {
                        const visitorCapability = readVisitorCapability(body);
                        if (visitorCapability) {
                            visitorCapabilityRef.current = visitorCapability;
                            window.sessionStorage.setItem(
                                visitorCapabilitySessionStorageKey,
                                visitorCapability,
                            );
                        }
                        setVisitors(readVisitors(body));
                    }
                } else if (
                    response.status === 400 &&
                    look &&
                    rejectsLook(await response.json().catch(() => null))
                ) {
                    sendLook = false;
                    retryNow = true;
                } else if (active) {
                    expireStaleVisitors();
                }
            } catch {
                // The local avatar stays playable when live presence is unavailable.
                if (active) {
                    expireStaleVisitors();
                }
            } finally {
                if (active) {
                    schedule(retryNow ? 0 : presenceRefreshMs);
                }
            }
        };

        const leave = () => {
            const visitorCapability = visitorCapabilityRef.current;
            if (!visitorCapability) {
                return;
            }
            navigator.sendBeacon(
                endpoint,
                new Blob(
                    [
                        JSON.stringify({
                            action: 'leave',
                            visitorCapability,
                            visitorId,
                        }),
                    ],
                    { type: 'application/json' },
                ),
            );
        };

        setVisitors([]);
        schedule(0);
        window.addEventListener('pagehide', leave);
        return () => {
            active = false;
            if (timeout) {
                clearTimeout(timeout);
            }
            abortController.abort();
            window.removeEventListener('pagehide', leave);
            leave();
            setVisitors([]);
        };
    }, [gardenId, visitorId]);

    return useMemo(
        () => ({
            localAvatarUrl,
            localVisitorId: visitorId ?? 'visitor-initializing',
            onLocalPresenceChange,
            visitors,
        }),
        [localAvatarUrl, onLocalPresenceChange, visitorId, visitors],
    );
}
