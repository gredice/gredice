export type ScheduleTaskKind = 'operation' | 'planting' | 'selected';

export function getScheduleTaskAnchorId(
    kind: ScheduleTaskKind,
    taskId: number,
) {
    return `schedule-task-${kind === 'selected' ? 'selected-planting' : kind}-${taskId}`;
}

export function getScheduleOperationProofRequirementsId(operationId: number) {
    return `schedule-operation-${operationId}-proof-requirements`;
}
