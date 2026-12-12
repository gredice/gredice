import { Suspense } from 'react';
import LoginDialog from '../components/auth/LoginDialog';
import { auth } from '../lib/auth/auth';
import { FarmTodayLoadingState } from './FarmTodayLoadingState';
import { FarmTodayView } from './FarmTodayView';
import { getFarmTodayData, getFarmTodayPhotos } from './farmTodayData';
import { FarmWeather } from './weather/FarmWeather';

export const dynamic = 'force-dynamic';

async function getFarmAuth() {
    try {
        return await auth(['farmer', 'admin']);
    } catch {
        return null;
    }
}

async function FarmTodayDashboard({
    accountId,
    sessionIncarnation,
    userId,
}: {
    accountId: string;
    sessionIncarnation: string;
    userId: string;
}) {
    const data = await getFarmTodayData(userId);
    return (
        <FarmTodayView
            data={data}
            photos={getFarmTodayPhotos(userId, data)}
            taskActionContext={{ accountId, sessionIncarnation, userId }}
            headerActions={
                'farms' in data ? (
                    <FarmWeather farms={data.farms ?? []} />
                ) : null
            }
        />
    );
}

export default async function Home() {
    const authContext = await getFarmAuth();

    return (
        <div className="w-full">
            {authContext ? (
                <Suspense fallback={<FarmTodayLoadingState />}>
                    <FarmTodayDashboard
                        accountId={authContext.accountId}
                        sessionIncarnation={authContext.sessionIncarnation}
                        userId={authContext.userId}
                    />
                </Suspense>
            ) : (
                <LoginDialog />
            )}
        </div>
    );
}
