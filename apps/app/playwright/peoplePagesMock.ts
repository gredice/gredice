import type {
    getCommunityEditRequest as getRequest,
    SelectAccountAchievement,
} from '@gredice/storage';
import { send } from './peopleActionsMock';

// The pages import these with the sign-in dialog, which only loads on a server.
export { AdminPageHeader } from '../components/admin/navigation/AdminPageHeader';
export { AdminPageTitle } from '../components/admin/navigation/AdminPageTitle';

const earlier = new Date('2026-12-01T12:00:00Z');

const achievement = {
    id: 1,
    accountId: 'racun-1',
    achievementKey: 'registration',
    status: 'pending',
    rewardSunflowers: 250,
    progressValue: null,
    threshold: null,
    metadata: null,
    earnedAt: earlier,
    approvedAt: null,
    approvedByUserId: null,
    rewardGrantedAt: null,
    deniedAt: null,
    deniedByUserId: null,
    createdAt: earlier,
    updatedAt: earlier,
} satisfies SelectAccountAchievement;

const communityEdit = {
    id: 7,
    status: 'pending',
    entityTypeName: 'plant',
    entityId: 42,
    publicPath: '/biljke/rajcica',
    sectionKey: null,
    submitterUserId: 'korisnik-1',
    submitterName: 'Ana Primjer',
    submitterEmail: null,
    submitterNote: null,
    submitterMessage: null,
    reviewerUserId: null,
    reviewerName: null,
    reviewerNote: null,
    applicationFailureReason: null,
    reviewedAt: null,
    appliedAt: null,
    createdAt: earlier,
    updatedAt: earlier,
    changes: [],
} satisfies Awaited<ReturnType<typeof getRequest>>;

export const auth = async () => {};
export const revalidatePath = () => {};

export const getAchievements = async () => [
    achievement,
    { ...achievement, id: 2, status: 'denied' },
    { ...achievement, id: 3, status: 'approved' },
];

export const getCommunityEditRequest = async () => communityEdit;
export const parseCommunityEntitySuggestionRequest = () => null;

export const getSunflowers = async () => 1200;
export const getSunflowersHistory = async () => [];
export const knownEventTypes = { accounts: {} };
export const earnSunflowers = (
    accountId: string,
    amount: number,
    reason: string,
) => send('earn', accountId, amount, reason);

export const DELIVERY_SATISFACTION_SURVEY_KEY = 'delivery_satisfaction';
// Only read when a response list is filtered by date.
export const getTimeZoneDayRange = () => undefined;
export const isCalendarDateKey = () => false;
