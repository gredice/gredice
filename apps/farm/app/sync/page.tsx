import { AuthProtectedSection, SignedOut } from '@gredice/ui/auth/server';
import LoginDialog from '../../components/auth/LoginDialog';
import { FarmPage } from '../../components/FarmPage';
import { FarmPageHeader } from '../../components/FarmPageHeader';
import { HomeButton } from '../../components/HomeButton';
import { auth } from '../../lib/auth/auth';
import { OperationCompletionReview } from './OperationCompletionReview';
import { getSyncTasks } from './syncTasks';

export const dynamic = 'force-dynamic';

async function FarmSyncReview() {
    const { userId, accountId } = await auth(['farmer', 'admin']);
    const tasks = await getSyncTasks(userId).catch(() => null);
    return (
        <FarmPage>
            <FarmPageHeader
                title="Slanje i potvrde"
                back={<HomeButton className="-ml-2" title="Natrag na Danas" />}
            />
            {tasks === null && (
                <p
                    role="status"
                    className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/50 dark:text-amber-100"
                >
                    Raspored nije dostupan. Prikazani su samo lokalni podaci.
                </p>
            )}
            <OperationCompletionReview
                tasks={tasks ?? []}
                owner={{ userId, accountId }}
            />
        </FarmPage>
    );
}

export default function FarmSyncPage() {
    const authFarmer = auth.bind(null, ['farmer', 'admin']);
    return (
        <>
            <AuthProtectedSection auth={authFarmer}>
                <FarmSyncReview />
            </AuthProtectedSection>
            <SignedOut auth={authFarmer}>
                <LoginDialog />
            </SignedOut>
        </>
    );
}
