import { listSocialAccounts, listSocialPosts } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { auth } from '../../../lib/auth/auth';
import { SocialIntegrationsOverview } from '../settings/integrations/social/_components/SocialIntegrationsOverview';
import {
    settingsSectionHref,
    settingsSections,
} from '../settings/settingsSections';
import { SocialPublishingComposer } from './SocialPublishingComposer';

export default async function SocialPublishingPage() {
    await auth(['admin']);
    const [accounts, recentPosts] = await Promise.all([
        listSocialAccounts(),
        listSocialPosts(),
    ]);

    return (
        <div className="space-y-4">
            <h1 className="text-xl font-semibold">Društvene objave</h1>
            <p className="text-sm text-muted-foreground">
                Upravljanje objavama, redom i zakazanim slanjem za društvene
                kanale Gredica.
            </p>
            <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold">
                        Društvene integracije
                    </h2>
                    <Button
                        href={settingsSectionHref(
                            settingsSections.integrations,
                        )}
                        variant="outlined"
                        size="sm"
                    >
                        Otvori postavke
                    </Button>
                </div>
                <SocialIntegrationsOverview accounts={accounts} />
            </section>
            <SocialPublishingComposer
                accounts={accounts}
                recentPosts={recentPosts.slice(0, 20)}
            />
        </div>
    );
}
