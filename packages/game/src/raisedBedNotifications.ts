import {
    detailedRaisedBedInspectionNotificationType,
    operationCanceledNotificationType,
    operationCompletedNotificationType,
    raisedBedFieldPhotoCompletedNotificationType,
    raisedBedPhotoCompletedNotificationType,
} from '@gredice/js/notifications';

export type RaisedBedGardenNotificationPriority =
    | 'critical'
    | 'high'
    | 'normal'
    | 'low';

export type RaisedBedGardenNotification = {
    id: string;
    header: string;
    content: string;
    category: string;
    type: string;
    priority: RaisedBedGardenNotificationPriority;
    gardenId: number | null;
    raisedBedId: number | null;
    imageUrl: string | null;
    iconUrl: string | null;
    linkUrl: string | null;
    metadata: Record<string, unknown>;
    readAt: Date | null;
    timestamp: Date;
    createdAt: Date;
};

export type RaisedBedGardenNotificationKind =
    | 'raisedBedPhoto'
    | 'raisedBedFieldPhoto'
    | 'visual'
    | 'fieldOrPlantUpdate'
    | 'text';

export type SelectedRaisedBedGardenNotification = Omit<
    RaisedBedGardenNotification,
    'raisedBedId'
> & {
    kind: RaisedBedGardenNotificationKind;
    raisedBedId: number;
};

export function raisedBedNotificationDisplayContent(content: string) {
    return content
        .replace(/!\[([^\]]*)\]\([^)]*\)/gu, '$1')
        .replace(/\[([^\]]+)\]\([^)]*\)/gu, '$1')
        .replace(/[*_`#]+/gu, '')
        .replace(/\s+/gu, ' ')
        .trim();
}

const kindPriority: Record<RaisedBedGardenNotificationKind, number> = {
    raisedBedPhoto: 0,
    raisedBedFieldPhoto: 1,
    visual: 2,
    fieldOrPlantUpdate: 3,
    text: 4,
};

const storedPriority: Record<RaisedBedGardenNotificationPriority, number> = {
    critical: 0,
    high: 1,
    normal: 2,
    low: 3,
};

const fieldOrPlantTypePattern = /(?:^|_)(?:field|plant|planting)(?:_|$)/u;

function hasMedia(notification: RaisedBedGardenNotification) {
    return Boolean(
        notification.imageUrl?.trim() || notification.iconUrl?.trim(),
    );
}

function hasFieldTarget(metadata: Record<string, unknown>) {
    return (
        (typeof metadata.positionIndex === 'number' &&
            Number.isSafeInteger(metadata.positionIndex) &&
            metadata.positionIndex >= 0) ||
        (typeof metadata.raisedBedFieldId === 'number' &&
            Number.isSafeInteger(metadata.raisedBedFieldId) &&
            metadata.raisedBedFieldId > 0)
    );
}

function hasFieldLinkTarget(linkUrl: string | null) {
    if (!linkUrl) {
        return false;
    }

    try {
        const fieldParam = new URL(
            linkUrl,
            'https://vrt.gredice.test',
        ).searchParams.get('polje');
        if (!fieldParam || !/^\d+$/u.test(fieldParam)) {
            return false;
        }
        const fieldNumber = Number(fieldParam);
        return Number.isSafeInteger(fieldNumber) && fieldNumber > 0;
    } catch {
        return false;
    }
}

function classifyRaisedBedGardenNotification(
    notification: RaisedBedGardenNotification,
): RaisedBedGardenNotificationKind {
    const hasImage = Boolean(notification.imageUrl?.trim());
    if (
        hasImage &&
        notification.type === raisedBedPhotoCompletedNotificationType
    ) {
        return 'raisedBedPhoto';
    }
    if (
        hasImage &&
        (notification.type === raisedBedFieldPhotoCompletedNotificationType ||
            hasFieldLinkTarget(notification.linkUrl))
    ) {
        return 'raisedBedFieldPhoto';
    }
    if (hasMedia(notification)) {
        return 'visual';
    }
    if (
        notification.type === operationCompletedNotificationType ||
        notification.type === operationCanceledNotificationType
    ) {
        return 'text';
    }
    if (
        hasFieldTarget(notification.metadata) ||
        hasFieldLinkTarget(notification.linkUrl) ||
        fieldOrPlantTypePattern.test(notification.type)
    ) {
        return 'fieldOrPlantUpdate';
    }
    return 'text';
}

function timestampValue(value: Date) {
    const timestamp = value.getTime();
    return Number.isFinite(timestamp) ? timestamp : Number.NEGATIVE_INFINITY;
}

function compareNotifications(
    left: SelectedRaisedBedGardenNotification,
    right: SelectedRaisedBedGardenNotification,
) {
    const kindDifference = kindPriority[left.kind] - kindPriority[right.kind];
    if (kindDifference !== 0) {
        return kindDifference;
    }

    // The garden endpoint places photos before icon-only notices.
    if (left.kind === 'visual') {
        const imageDifference =
            Number(Boolean(right.imageUrl?.trim())) -
            Number(Boolean(left.imageUrl?.trim()));
        if (imageDifference !== 0) return imageDifference;
    }

    const storedPriorityDifference =
        storedPriority[left.priority] - storedPriority[right.priority];
    if (storedPriorityDifference !== 0) {
        return storedPriorityDifference;
    }

    const timestampDifference =
        timestampValue(right.timestamp) - timestampValue(left.timestamp);
    if (timestampDifference !== 0) {
        return timestampDifference;
    }

    const createdAtDifference =
        timestampValue(right.createdAt) - timestampValue(left.createdAt);
    if (createdAtDifference !== 0) {
        return createdAtDifference;
    }

    if (left.id === right.id) {
        return 0;
    }
    return left.id > right.id ? -1 : 1;
}

function isEligibleRaisedBedGardenNotification({
    gardenId,
    notification,
    raisedBedIds,
}: {
    gardenId: number;
    notification: RaisedBedGardenNotification;
    raisedBedIds: ReadonlySet<number>;
}) {
    if (
        notification.readAt !== null ||
        notification.gardenId !== gardenId ||
        notification.raisedBedId === null ||
        !raisedBedIds.has(notification.raisedBedId) ||
        notification.type === detailedRaisedBedInspectionNotificationType
    ) {
        return false;
    }

    return (
        notification.category === 'garden' ||
        notification.category === 'general' ||
        hasMedia(notification)
    );
}

export function groupRaisedBedGardenNotifications({
    gardenId,
    notifications,
    raisedBedIds,
}: {
    gardenId: number;
    notifications: readonly RaisedBedGardenNotification[];
    raisedBedIds: readonly number[];
}) {
    const eligibleRaisedBedIds = new Set(raisedBedIds);
    const byBed = new Map<number, SelectedRaisedBedGardenNotification[]>();

    for (const notification of notifications) {
        if (
            !isEligibleRaisedBedGardenNotification({
                gardenId,
                notification,
                raisedBedIds: eligibleRaisedBedIds,
            }) ||
            notification.raisedBedId === null
        ) {
            continue;
        }

        const candidate: SelectedRaisedBedGardenNotification = {
            ...notification,
            kind: classifyRaisedBedGardenNotification(notification),
            raisedBedId: notification.raisedBedId,
        };
        const group = byBed.get(candidate.raisedBedId);
        if (group) group.push(candidate);
        else byBed.set(candidate.raisedBedId, [candidate]);
    }

    return Array.from(eligibleRaisedBedIds).flatMap((raisedBedId) => {
        const group = byBed.get(raisedBedId);
        return group
            ? [{ raisedBedId, notifications: group.sort(compareNotifications) }]
            : [];
    });
}

// Suncokret still chooses a single update from each bed's leading notice.
export function selectRaisedBedGardenNotifications(
    input: Parameters<typeof groupRaisedBedGardenNotifications>[0],
) {
    return groupRaisedBedGardenNotifications(input).map(
        (group) => group.notifications[0],
    );
}
