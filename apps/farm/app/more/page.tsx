import LoginDialog from '../../components/auth/LoginDialog';
import { FarmPage } from '../../components/FarmPage';
import { FarmPageHeader } from '../../components/FarmPageHeader';
import { HomeButton } from '../../components/HomeButton';
import { FarmToolLinks } from '../../components/navigation/FarmToolLinks';
import { auth } from '../../lib/auth/auth';
import { FarmAccountMenu } from './FarmAccountMenu';

export const dynamic = 'force-dynamic';

export default async function FarmMorePage() {
    const session = await auth(['farmer', 'admin']).catch(() => null);
    if (!session) return <LoginDialog />;
    return (
        <FarmPage>
            <FarmPageHeader
                title="Više"
                back={<HomeButton className="-ml-2" title="Natrag na Danas" />}
            />
            <div className="grid items-start gap-5 min-[960px]:grid-cols-2">
                <FarmToolLinks />
                <section
                    aria-labelledby="account-heading"
                    className="space-y-3"
                >
                    <h2 className="farm-section-title" id="account-heading">
                        Račun
                    </h2>
                    <FarmAccountMenu
                        sessionIncarnation={session.sessionIncarnation}
                        userId={session.userId}
                    />
                </section>
            </div>
        </FarmPage>
    );
}
