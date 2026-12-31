// The page imports it with the sign-in dialog, which only loads on a server.
export { AdminPageHeader } from '../components/admin/navigation/AdminPageHeader';

const date = new Date('2026-12-20T10:00:00Z');

/** The farm's own tasks have no customer. */
const tasks: Record<number, { status: string; accountId: string | null }> = {
    1: { status: 'planned', accountId: 'account-test' },
    2: { status: 'planned', accountId: null },
    3: { status: 'completed', accountId: 'account-test' },
    4: { status: 'canceled', accountId: 'account-test' },
    5: { status: 'canceled', accountId: null },
};

export const getOperationById = async (id: number) => ({
    ...tasks[id],
    id,
    entityId: 5,
    taskVersionEventId: 40,
    farmId: 3,
    isAccepted: true,
    assignedUserIds: [],
    timestamp: date,
    createdAt: date,
});
export const getEntitiesFormatted = async () => [
    { id: 5, information: { label: 'Zalijevanje' } },
];
export const getAccount = async () => ({
    accountUsers: [{ user: { displayName: 'Ana Anić' } }],
});
export const getFarm = async (id: number) => ({ id, name: 'Test' });
export const getGarden = async () => undefined;
export const getRaisedBed = async () => undefined;
export const getOperationPrices = async () => [];
export const getAssignableFarmUsersByOperationIds = async () => ({});
export const auth = async () => {};
export const RelatedKnowledge = () => null;
