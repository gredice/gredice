import { AuthProtectedSection, SignedOut } from '@gredice/ui/auth/server';
import LoginDialog from '../../components/auth/LoginDialog';
import { FarmPage } from '../../components/FarmPage';
import { FarmPageHeader } from '../../components/FarmPageHeader';
import { HomeButton } from '../../components/HomeButton';
import { auth } from '../../lib/auth/auth';
import { FarmHandbook } from '../FarmHandbook';
import { getFarmScheduleOperationsData } from '../schedule/scheduleData';

export const dynamic = 'force-dynamic';

async function OperationsHandbookContent() {
    await auth(['farmer', 'admin']);
    const operationsData = (await getFarmScheduleOperationsData()) ?? [];

    return (
        <FarmPage>
            <FarmPageHeader
                back={
                    <HomeButton
                        href="/more"
                        title="Povratak na Više"
                        className="-ml-2"
                    />
                }
                title="Priručnik radnji"
            />
            <FarmHandbook kind="operations" items={operationsData} />
        </FarmPage>
    );
}

export default function OperationsHandbookPage() {
    const authFarmer = auth.bind(null, ['farmer', 'admin']);

    return (
        <div className="w-full">
            <AuthProtectedSection auth={authFarmer}>
                <OperationsHandbookContent />
            </AuthProtectedSection>
            <SignedOut auth={authFarmer}>
                <LoginDialog />
            </SignedOut>
        </div>
    );
}
