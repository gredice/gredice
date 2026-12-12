import { getBrowserGrediceAppOrigin } from '@gredice/client';
import { safeUserDisplayName } from '@gredice/js/userDisplayName';
import { getUser } from '@gredice/storage';
import { AuthProtectedSection, SignedOut } from '@gredice/ui/auth/server';
import { Button } from '@gredice/ui/Button';
import { Cloud, Mail } from '@gredice/ui/icons';
import { UierReviewToggle } from '@gredice/ui/UierReview';
import LoginDialog from '../../components/auth/LoginDialog';
import { FarmPage } from '../../components/FarmPage';
import { FarmPageHeader } from '../../components/FarmPageHeader';
import { HomeButton } from '../../components/HomeButton';
import { auth } from '../../lib/auth/auth';
import { FarmProfileSettings } from './_components/FarmProfileSettings';
import { FarmSchedulePreferences } from './_components/FarmSchedulePreferences';
import { NotificationSettings } from './_components/NotificationSettings';

export const dynamic = 'force-dynamic';

async function FarmSettingsContent() {
    const { userId } = await auth(['farmer', 'admin']);
    const user = await getUser(userId);

    return (
        <FarmPage>
            <FarmPageHeader
                title="Postavke"
                back={
                    <HomeButton
                        className="-ml-2"
                        href="/more"
                        title="Povratak na Više"
                    />
                }
            />
            <div className="grid items-start gap-5 min-[960px]:grid-cols-2">
                <div id="obavijesti" className="min-w-0 scroll-mt-20">
                    <NotificationSettings />
                </div>
                <div className="min-w-0 space-y-5">
                    {user && (
                        <FarmProfileSettings
                            displayName={safeUserDisplayName(
                                user.displayName ?? user.userName,
                            )}
                            avatarUrl={user.avatarUrl}
                        />
                    )}
                    <FarmSchedulePreferences
                        userId={userId}
                        groupWateringOperations={
                            user?.farmScheduleGroupedWateringEnabled ?? true
                        }
                    />
                    <section
                        id="sinkronizacija-radnji"
                        className="scroll-mt-20 space-y-3"
                    >
                        <h2 className="farm-section-title">Rad i pristup</h2>
                        <div className="farm-list">
                            <Button
                                className="min-h-14 w-full justify-start rounded-none gap-3 px-4 font-semibold text-foreground"
                                href="/sync"
                                variant="plain"
                                startDecorator={
                                    <Cloud
                                        aria-hidden
                                        className="size-5 text-primary"
                                    />
                                }
                            >
                                Slanje i potvrde
                            </Button>
                            <Button
                                className="min-h-14 w-full justify-start rounded-none gap-3 px-4 font-semibold text-foreground"
                                href={new URL(
                                    '/kontakt',
                                    getBrowserGrediceAppOrigin('www'),
                                ).toString()}
                                navigation="document"
                                variant="plain"
                                startDecorator={
                                    <Mail
                                        aria-hidden
                                        className="size-5 text-primary"
                                    />
                                }
                            >
                                Kontaktiraj podršku
                            </Button>
                        </div>
                    </section>
                    <section className="space-y-3">
                        <h2 className="farm-section-title">
                            Povratne informacije
                        </h2>
                        <div className="farm-panel p-4">
                            <UierReviewToggle />
                        </div>
                    </section>
                </div>
            </div>
        </FarmPage>
    );
}

export default function FarmSettingsPage() {
    const authFarmer = auth.bind(null, ['farmer', 'admin']);

    return (
        <>
            <AuthProtectedSection auth={authFarmer}>
                <FarmSettingsContent />
            </AuthProtectedSection>
            <SignedOut auth={authFarmer}>
                <LoginDialog />
            </SignedOut>
        </>
    );
}
