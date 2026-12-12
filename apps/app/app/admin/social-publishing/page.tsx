import { listSocialAccounts, listSocialPosts } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { auth } from '../../../lib/auth/auth';
import { KnownPages } from '../../../src/KnownPages';
import { getKnowledgeDetail } from '../knowledge/data';
import { SocialIntegrationsOverview } from '../settings/integrations/social/_components/SocialIntegrationsOverview';
import {
    settingsSectionHref,
    settingsSections,
} from '../settings/settingsSections';
import { planHandoff } from '../social-planner/socialPlannerModel';
import { SocialPublishingComposer } from './SocialPublishingComposer';

type HandoffQuery = {
    plan?: string | string[];
    channel?: string | string[];
    version?: string | string[];
};

async function loadHandoff({ plan, channel, version }: HandoffQuery) {
    if (
        typeof plan !== 'string' ||
        typeof channel !== 'string' ||
        typeof version !== 'string' ||
        !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(plan)
    )
        return null;
    const detail = await getKnowledgeDetail(plan);
    if (!detail) return null;
    return planHandoff(detail.item, detail.section.canEdit, channel, version);
}

export default async function SocialPublishingPage({
    searchParams,
}: {
    searchParams: Promise<HandoffQuery>;
}) {
    await auth(['admin']);
    const [accounts, recentPosts, params] = await Promise.all([
        listSocialAccounts(),
        listSocialPosts(),
        searchParams,
    ]);
    const handoff = await loadHandoff(params);

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="text-xl font-semibold">Društvene objave</h1>
                <Button href={KnownPages.SocialPlanner} variant="outlined">
                    Planer objava
                </Button>
            </div>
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
            {params.plan !== undefined && !handoff && (
                <p role="alert" className="text-sm text-red-600">
                    Plan nije dostupan ili se promijenio. Ponovno ga otvori u
                    planeru.
                </p>
            )}
            <SocialPublishingComposer
                key={
                    handoff
                        ? JSON.stringify([
                              params.plan,
                              params.channel,
                              params.version,
                          ])
                        : 'empty'
                }
                handoff={handoff}
                accounts={accounts}
                recentPosts={recentPosts.slice(0, 20)}
            />
        </div>
    );
}
