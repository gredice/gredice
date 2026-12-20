import {
    operationCompletedNotificationType,
    raisedBedPhotoCompletedNotificationType,
} from '@gredice/js/notifications';
import { Canvas } from '@react-three/fiber/legacy';
import { useState } from 'react';
import { useHoveredBlockStore } from '../../../packages/game/src/controls/useHoveredBlockStore';
import {
    RaisedBedNotificationBubble,
    RaisedBedNotificationImageViewer,
    useRaisedBedNotificationBubbleExits,
} from '../../../packages/game/src/hud/RaisedBedNotificationBubbles';
import type { RaisedBedNotificationViewerImage } from '../../../packages/game/src/hud/RaisedBedNotificationSurface';
import type { SelectedRaisedBedGardenNotification } from '../../../packages/game/src/raisedBedNotifications';

const notificationImage =
    'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22280%22 height=%22200%22 viewBox=%220 0 280 200%22%3E%3Crect width=%22280%22 height=%22200%22 fill=%22%23589b47%22/%3E%3Cpath d=%22M20 145L90 80l45 42 38-30 87 67H20z%22 fill=%22%23d9efad%22/%3E%3C/svg%3E';

function fixtureNotification({
    content,
    imageUrl = notificationImage,
}: {
    content?: string;
    imageUrl?: string | null;
} = {}): SelectedRaisedBedGardenNotification {
    const timestamp = new Date('2026-08-11T12:00:00.000Z');
    return {
        category: 'garden',
        content:
            content ??
            (imageUrl
                ? 'Stigla je nova fotografija gredice.'
                : 'Danas je na gredici **Sjever** odrađena **Održavajuća rezidba**.'),
        createdAt: timestamp,
        gardenId: 8,
        header: imageUrl
            ? 'Nova fotografija gredice Sjever'
            : 'Održavajuća rezidba',
        iconUrl: null,
        id: 'raised-bed-photo-notification',
        imageUrl,
        kind: imageUrl ? 'raisedBedPhoto' : 'text',
        linkUrl: '/?gredica=Gredica%20Sjever',
        metadata: {},
        priority: 'normal',
        raisedBedId: 17,
        readAt: null,
        timestamp,
        type: imageUrl
            ? raisedBedPhotoCompletedNotificationType
            : operationCompletedNotificationType,
    };
}

const block = { id: 'bed-north', name: 'Raised_Bed', rotation: 0 };
const adjacentBlock = { ...block, id: 'bed-east' };

export function RaisedBedNotificationBubbleFixture({
    gallery = false,
    overlap = false,
    content,
    imageUrl,
}: {
    gallery?: boolean;
    overlap?: boolean;
    content?: string;
    imageUrl?: string | null;
}) {
    const [ready, setReady] = useState(false);
    const [bubbleOpenCount, setBubbleOpenCount] = useState(0);
    const [dismissCount, setDismissCount] = useState(0);
    const [imageOpenCount, setImageOpenCount] = useState(0);
    const [raisedBedClickCount, setRaisedBedClickCount] = useState(0);
    const [positionX, setPositionX] = useState(0);
    const hovered = useHoveredBlockStore((state) => state.hoveredBlock);
    const [notifications, setNotifications] = useState(() => {
        const first = fixtureNotification({ content, imageUrl });
        if (!gallery) return [first];
        const operation = fixtureNotification({ imageUrl: null });
        return [
            first,
            { ...operation, id: 'prune' },
            {
                ...operation,
                id: 'water',
                header: 'Zalijevanje',
                content: 'Gredica je zalivena.',
            },
        ];
    });
    function remove(id: string) {
        setNotifications((items) => items.filter((item) => item.id !== id));
    }
    const [viewerImage, setViewerImage] =
        useState<RaisedBedNotificationViewerImage | null>(null);
    const [eastNotifications, setEastNotifications] = useState(() =>
        overlap
            ? [
                  {
                      ...fixtureNotification(),
                      raisedBedId: 18,
                      id: 'east',
                  },
              ]
            : [],
    );
    // As in the garden: a card whose last item goes plays its exit.
    const bubbles = useRaisedBedNotificationBubbleExits([
        ...(notifications.length ? [{ raisedBedId: 17, notifications }] : []),
        ...(eastNotifications.length
            ? [{ raisedBedId: 18, notifications: eastNotifications }]
            : []),
    ]);

    return (
        <div
            data-bubble-open-count={bubbleOpenCount}
            data-hovered={hovered?.id ?? ''}
            data-dismiss-count={dismissCount}
            data-image-open-count={imageOpenCount}
            data-position-x={positionX}
            data-raised-bed-click-count={raisedBedClickCount}
            data-render-ready={ready ? 'true' : 'false'}
            data-testid="raised-bed-notification-bubble-fixture"
            style={{
                height: 400,
                position: 'relative',
                width: 'min(400px, 100vw)',
            }}
        >
            <button
                type="button"
                data-testid="move-notification-anchor"
                onClick={() =>
                    setPositionX((current) => (current === 0 ? 1 : 0))
                }
                style={{ position: 'absolute', right: 0, top: 0, zIndex: 2 }}
            >
                Pomakni obavijest
            </button>
            <Canvas
                orthographic
                camera={{ position: [0, 0, 10], zoom: 70 }}
                frameloop="always"
                onCreated={() => setReady(true)}
            >
                {/* biome-ignore lint/a11y/noStaticElementInteractions: this Three.js mesh is the underlying raised-bed hit target exercised by the interaction test */}
                <mesh
                    onClick={() => setRaisedBedClickCount((count) => count + 1)}
                >
                    <planeGeometry args={[3, 2]} />
                    <meshBasicMaterial color="#589b47" />
                </mesh>
                {bubbles.map(({ group, leaving }) =>
                    group.raisedBedId === 18 ? (
                        <RaisedBedNotificationBubble
                            block={adjacentBlock}
                            key={group.raisedBedId}
                            leaving={leaving}
                            notifications={group.notifications}
                            onDismiss={({ id }) =>
                                setEastNotifications((items) =>
                                    items.filter((item) => item.id !== id),
                                )
                            }
                            onOpen={() => undefined}
                            onOpenImage={() => undefined}
                            position={[1, 0.25, 0]}
                        />
                    ) : (
                        <RaisedBedNotificationBubble
                            block={block}
                            key={group.raisedBedId}
                            leaving={leaving}
                            notifications={group.notifications}
                            onDismiss={({ id }) => {
                                setDismissCount((count) => count + 1);
                                remove(id);
                            }}
                            onOpen={({ id }) => {
                                setBubbleOpenCount((count) => count + 1);
                                remove(id);
                            }}
                            onOpenImage={({ id, header }, imageUrl) => {
                                setImageOpenCount((count) => count + 1);
                                setViewerImage({
                                    alt: header,
                                    src: imageUrl,
                                });
                                remove(id);
                            }}
                            position={[positionX, 0.25, 0]}
                        />
                    ),
                )}
            </Canvas>
            <RaisedBedNotificationImageViewer
                image={viewerImage}
                onClose={() => setViewerImage(null)}
            />
        </div>
    );
}
