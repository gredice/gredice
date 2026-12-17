import { cartOperation } from '@apps/garden/tests/GardenOperationsHudStory';
import {
    operationCanceledNotificationType,
    operationCompletedNotificationType,
    raisedBedPhotoCompletedNotificationType,
} from '@gredice/js/notifications';
import { RaisedBedNotificationBubbleContent } from '@packages/game/hud/RaisedBedNotificationSurface';
import type { SelectedRaisedBedGardenNotification } from '@packages/game/raisedBedNotifications';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';

const timestamp = new Date('2026-06-11T12:00:00Z');
const watering = {
    ...cartOperation,
    attributes: {
        ...cartOperation.attributes,
        stage: {
            id: 1,
            information: { name: 'watering', label: 'Zalijevanje' },
        },
    },
};
const action: SelectedRaisedBedGardenNotification = {
    id: 'watering',
    gardenId: 1,
    raisedBedId: 1,
    category: 'garden',
    type: operationCompletedNotificationType,
    kind: 'text',
    priority: 'high',
    header: 'Zalijevanje',
    content: 'Danas je na gredici **Ljupki Vjetar** odrađeno zalijevanje.',
    metadata: { operationEntityId: watering.id },
    imageUrl: null,
    iconUrl: null,
    linkUrl: null,
    readAt: null,
    timestamp,
    createdAt: timestamp,
};
const photo: SelectedRaisedBedGardenNotification = {
    ...action,
    id: 'photo',
    header: 'Nova fotografija gredice Ljupki Vjetar',
    content: '',
    imageUrl: '/operation-photos/gredica.jpg',
    kind: 'raisedBedPhoto',
    type: raisedBedPhotoCompletedNotificationType,
    metadata: {},
};
const canceled = {
    ...action,
    id: 'canceled',
    type: operationCanceledNotificationType,
    header: 'Radnja je otkazana',
    content: 'Zalijevanje je otkazano zbog kiše. Sredstva su ti vraćena.',
};
const note: SelectedRaisedBedGardenNotification = {
    ...action,
    id: 'plant-removed',
    kind: 'fieldOrPlantUpdate',
    type: 'plant_removed',
    header: '🧹 Biljka Rajčica mini red cherry je uklonjena!',
    content:
        'U gredici Hrabra Jabuka na poziciji 8 biljka Rajčica mini red cherry je uklonjena. Polje je spremno za novu sadnju.',
    metadata: {},
};

const meta = {
    title: 'packages/game/HUD/Raised Beds/RaisedBedNotificationBubbleContent',
    component: RaisedBedNotificationBubbleContent,
    tags: ['autodocs'],
    parameters: {
        layout: 'centered',
        docs: {
            description: {
                component:
                    'Swipe, scroll or use the arrow keys to browse a bed’s unread notifications. The progress marker slides between items and updates instantly with reduced motion.',
            },
        },
    },
    args: {
        notifications: [action],
        operations: [watering],
        onOpen: fn(),
        onDismiss: fn(),
        onOpenImage: fn(),
    },
} satisfies Meta<typeof RaisedBedNotificationBubbleContent>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Action: Story = {};
export const Photo: Story = { args: { notifications: [photo] } };
export const Gallery: Story = {
    args: { notifications: [photo, action, note, canceled] },
};
export const LongGallery: Story = {
    args: {
        notifications: [
            note,
            photo,
            canceled,
            ...Array.from({ length: 10 }, (_, index) => ({
                ...action,
                id: `watering-${index}`,
                content: `Zaliveno je polje ${index + 1} na gredici Ljupki Vjetar.`,
            })),
        ],
    },
};
