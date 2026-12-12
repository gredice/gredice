import { AuthProtectedSection, SignedOut } from '@gredice/ui/auth/server';
import LoginDialog from '../../components/auth/LoginDialog';
import { FarmPage } from '../../components/FarmPage';
import { FarmPageHeader } from '../../components/FarmPageHeader';
import { HomeButton } from '../../components/HomeButton';
import { auth } from '../../lib/auth/auth';
import { FarmHandbook } from '../FarmHandbook';
import { getFarmSchedulePlantSorts } from '../schedule/scheduleData';

export const dynamic = 'force-dynamic';

async function PlantsHandbookContent() {
    await auth(['farmer', 'admin']);
    const plantSortsData = (await getFarmSchedulePlantSorts()) ?? [];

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
                title="Biljke"
            />
            <FarmHandbook kind="plants" items={plantSortsData} />
        </FarmPage>
    );
}

export default function PlantsHandbookPage() {
    const authFarmer = auth.bind(null, ['farmer', 'admin']);

    return (
        <div className="w-full">
            <AuthProtectedSection auth={authFarmer}>
                <PlantsHandbookContent />
            </AuthProtectedSection>
            <SignedOut auth={authFarmer}>
                <LoginDialog />
            </SignedOut>
        </div>
    );
}
