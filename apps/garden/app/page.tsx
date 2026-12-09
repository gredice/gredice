import { SignedIn, SignedOut } from '@gredice/ui/auth';
import type { Viewport } from 'next';
import { cookies } from 'next/headers';
import { Suspense } from 'react';
import { TemporaryAccountBootstrap } from '../components/auth/TemporaryAccountBootstrap';
import { TemporaryAccountUpgradeModal } from '../components/auth/TemporaryAccountUpgradeModal';
import { GameSceneWithAnalytics } from '../components/game/GameSceneWithAnalytics';
import { GardenRouteLoading } from '../components/game/GardenRouteLoading';
import { getGardenGameFlags } from './getGardenGameFlags';
import { KestenijadaDiscoveryEntry } from './kestenijada/KestenijadaDiscoveryEntry';

const impersonationFlagCookieName = 'gredice_impersonating';

// Garden experience routes paint edge to edge. Other Garden routes keep the
// root viewport behavior so their document UI remains safely contained.
export const viewport: Viewport = {
    initialScale: 1,
    maximumScale: 1,
    themeColor: '#2e6f40',
    userScalable: false,
    viewportFit: 'cover',
    width: 'device-width',
};

export default function Home() {
    return (
        <Suspense fallback={<GardenRouteLoading />}>
            <GardenHome />
        </Suspense>
    );
}

async function GardenHome() {
    const cookieStore = await cookies();
    const suppressOpeningHud =
        cookieStore.get(impersonationFlagCookieName)?.value === '1';
    const flags = await getGardenGameFlags();

    return (
        <div className="grid grid-cols-1 h-[100dvh] relative overflow-hidden bg-game-sky">
            <SignedIn>
                <GameSceneWithAnalytics
                    flags={flags}
                    autumnActivityEnabled={
                        process.env
                            .NEXT_PUBLIC_GREDICE_AUTUMN_ACTIVITY_ENABLED ===
                        'true'
                    }
                    gardenPacksEnabled={
                        process.env.NEXT_PUBLIC_GREDICE_GARDEN_PACKS_ENABLED ===
                        'true'
                    }
                    coordinateInitialReveal
                    suppressOpeningHud={suppressOpeningHud}
                    trackAvatarFirstRoute={
                        process.env.VERCEL_ENV === 'production'
                    }
                    trackGardenPerformance={
                        process.env.VERCEL_ENV === 'production'
                    }
                    performanceRelease={process.env.VERCEL_GIT_COMMIT_SHA?.slice(
                        0,
                        12,
                    )}
                />
            </SignedIn>
            <SignedOut>
                <TemporaryAccountBootstrap>
                    {/* The preview sits behind the sign-in dialog, so it must
                        not hold up the dialog or the guest bootstrap. Pacing
                        keeps a slow GPU off the main thread, and the static
                        cache's captures would only add startup GPU work to a
                        scene that is replaced on sign-in. */}
                    <GameSceneWithAnalytics
                        flags={flags}
                        mockGarden
                        hideHud
                        deferDetails
                        gpuFramePacing
                        staticOpaqueSceneCache={false}
                    />
                </TemporaryAccountBootstrap>
            </SignedOut>
            <Suspense fallback={null}>
                <KestenijadaDiscoveryEntry />
            </Suspense>
            <TemporaryAccountUpgradeModal />
        </div>
    );
}
