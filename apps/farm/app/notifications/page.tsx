import { AuthProtectedSection, SignedOut } from '@gredice/ui/auth/server';
import LoginDialog from '../../components/auth/LoginDialog';
import { FarmPage } from '../../components/FarmPage';
import { auth } from '../../lib/auth/auth';
import { FarmNotificationsPanel } from './FarmNotificationsPanel';

export const dynamic = 'force-dynamic';

function FarmNotificationsContent() {
    return (
        <FarmPage>
            <FarmNotificationsPanel />
        </FarmPage>
    );
}

export default function FarmNotificationsPage() {
    const authFarmer = auth.bind(null, ['farmer', 'admin']);

    return (
        <>
            <AuthProtectedSection auth={authFarmer}>
                <FarmNotificationsContent />
            </AuthProtectedSection>
            <SignedOut auth={authFarmer}>
                <LoginDialog />
            </SignedOut>
        </>
    );
}
