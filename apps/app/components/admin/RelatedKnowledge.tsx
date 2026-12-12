import { listKnowledgeBacklinks } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Add, Book } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { knowledgeActor } from '../../app/admin/knowledge/data';
import { KnownPages } from '../../src/KnownPages';
import { EntityDetailsPanelCard } from './details/EntityDetailsPanelCard';

export async function RelatedKnowledge({ path }: { path: string }) {
    const actor = await knowledgeActor();
    if (!actor.admin) return null;

    // During a rolling release, the knowledge schema may not exist yet.
    // Keep this optional read independent of the operational record.
    const guides = await listKnowledgeBacklinks(actor, path).catch(() => null);
    if (!guides) {
        return (
            <p className="text-sm text-muted-foreground" role="status">
                Povezane upute trenutačno nisu dostupne.
            </p>
        );
    }

    return (
        <EntityDetailsPanelCard
            title="Povezane upute"
            action={
                <Button
                    href={`${KnownPages.Knowledge}?related=${encodeURIComponent(path)}`}
                    prefetch={false}
                    size="sm"
                    variant="plain"
                    startDecorator={<Add className="size-4" />}
                >
                    Dodaj uputu
                </Button>
            }
        >
            {guides.length ? (
                <ul className="divide-y px-4 text-sm">
                    {guides.map((guide) => (
                        <li key={guide.id}>
                            <Link
                                prefetch={false}
                                href={KnownPages.KnowledgePage(guide.id)}
                                className="flex items-start gap-2 py-2 [overflow-wrap:anywhere] hover:underline"
                            >
                                <Book
                                    aria-hidden
                                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                                />
                                {guide.title}
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="px-4 text-sm text-muted-foreground">
                    Nema povezanih uputa.
                </p>
            )}
        </EntityDetailsPanelCard>
    );
}
