import {
    listKnowledge,
    listKnowledgeFiles,
    listKnowledgeMembers,
    listKnowledgeTable,
    readKnowledge,
} from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Card, CardContent } from '@gredice/ui/Card';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AdminPageHeader } from '../../../components/admin/navigation';
import { KnownPages } from '../../../src/KnownPages';
import { searchKnowledge } from './actions';
import { knowledgeActor } from './data';
import { KnowledgeCreate } from './KnowledgeCreate';
import { KnowledgeDocument } from './KnowledgeDocument';
import { KnowledgeFiles } from './KnowledgeFiles';
import { KnowledgeSearch } from './KnowledgeSearch';
import { KnowledgeTable } from './KnowledgeTable';
import { KnowledgeTree } from './KnowledgeTree';
import {
    ancestors,
    type KnowledgeQuery,
    kindLabels,
    safeRelatedPath,
} from './knowledgeModel';
import { SectionSettings } from './SectionSettings';

export async function KnowledgeWorkspace({
    query,
    id,
    admin = false,
}: {
    query: KnowledgeQuery;
    id?: string;
    admin?: boolean;
}) {
    const actor = await knowledgeActor();
    const base = admin ? '/admin/knowledge' : '/knowledge';
    const related = safeRelatedPath(query.related);
    const view = id
        ? 'document'
        : query.view === 'files'
          ? 'files'
          : query.view === 'trash'
            ? 'trash'
            : query.view === 'settings' && admin
              ? 'settings'
              : 'recent';
    const [{ sections, items }, detail] = await Promise.all([
        listKnowledge(actor),
        id ? readKnowledge(actor, id) : null,
    ]);
    if (id && !detail) notFound();
    const section =
        detail?.section ??
        sections.find((s) => s.id === query.section) ??
        sections[0];
    if (!section)
        return (
            <div className="p-6">
                Nemate pristup nijednom prostoru baze znanja.
            </div>
        );
    const inSection = items.filter((i) => i.sectionId === section.id);
    const rows =
        view === 'trash'
            ? (await listKnowledge(actor, { trash: true })).items
            : [...inSection]
                  .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
                  .slice(0, 15);
    const canEdit =
        section.canEdit && (actor.admin || detail?.item.kind === 'page');
    const [files, members, table] = await Promise.all([
        view === 'files' ||
        (detail && canEdit && detail.item.kind !== 'archive')
            ? listKnowledgeFiles(actor, section.id)
            : [],
        view === 'settings' && section.canManage
            ? listKnowledgeMembers(actor, section.id)
            : undefined,
        detail ? listKnowledgeTable(actor, detail.item.id) : [],
    ]);
    const links = [
        ['recent', 'Nedavno'],
        ['files', 'Datoteke'],
        ...(section.canEdit ? [['trash', 'Smeće']] : []),
        ...(admin ? [['settings', 'Prostori i pristup']] : []),
    ];
    const children = detail
        ? inSection.filter(
              (row) => row.parentId === id && row.kind !== 'archive',
          )
        : [];
    return (
        <div className="ph-no-capture @container/wiki min-w-0 space-y-4">
            {admin && <AdminPageHeader />}
            <header className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-xl font-semibold">
                    <Link href={base}>Baza znanja</Link>
                </h1>
                <div className="flex flex-wrap items-center gap-2">
                    {admin && (
                        <>
                            <Button
                                className="hidden @lg/wiki:inline-flex"
                                variant="outlined"
                                href={KnownPages.Projects}
                            >
                                Projekti
                            </Button>
                            <Button
                                className="hidden @lg/wiki:inline-flex"
                                variant="outlined"
                                href={KnownPages.SocialPlanner}
                            >
                                Planer objava
                            </Button>
                        </>
                    )}
                    {section.canEdit && (
                        <KnowledgeCreate
                            sectionId={section.id}
                            base={base}
                            related={related}
                        />
                    )}
                </div>
            </header>
            <KnowledgeSearch
                key={id ?? section.id + view}
                base={base}
                searchAction={searchKnowledge}
            />
            <div className="grid min-w-0 gap-4 @3xl/wiki:grid-cols-[15rem_minmax(0,1fr)]">
                <aside className="min-w-0 space-y-3">
                    <div className="flex flex-wrap gap-1">
                        {sections.map((s) => (
                            <Link
                                className={cx(
                                    'break-all rounded-md border px-2 py-1 text-sm',
                                    section.id === s.id &&
                                        'bg-accent text-accent-foreground font-semibold',
                                )}
                                href={`${base}?section=${s.id}${related ? `&related=${encodeURIComponent(related)}` : ''}`}
                                key={s.id}
                            >
                                {s.name}
                            </Link>
                        ))}
                    </div>
                    <p className="text-xs text-muted-foreground">
                        {section.restricted
                            ? 'Ograničen pristup'
                            : 'Administratori i članovi'}{' '}
                        · {section.canEdit ? 'Uređivanje' : 'Čitanje'}
                    </p>
                    <nav aria-label="Prikazi" className="flex flex-wrap gap-1">
                        {links.map(([key, label]) => (
                            <Link
                                key={key}
                                className={cx(
                                    'rounded-md px-2 py-1 text-sm hover:bg-muted',
                                    view === key && 'bg-muted font-semibold',
                                )}
                                href={`${base}?section=${section.id}&view=${key}`}
                            >
                                {label}
                            </Link>
                        ))}
                    </nav>
                    <KnowledgeTree
                        key={section.id}
                        rows={inSection}
                        selected={id}
                        base={base}
                    />
                </aside>
                <Card className="min-w-0">
                    <CardContent className="space-y-4">
                        {related && view === 'recent' && (
                            <p className="break-all text-sm">
                                Nova stranica sadržavat će vezu na {related}.
                            </p>
                        )}
                        {view === 'settings' ? (
                            <SectionSettings
                                key={section.id}
                                sectionId={section.id}
                                members={members}
                            />
                        ) : view === 'files' ? (
                            <KnowledgeFiles
                                sectionId={section.id}
                                files={files}
                                canEdit={section.canEdit}
                            />
                        ) : detail ? (
                            <>
                                <nav
                                    aria-label="Nadređene stranice"
                                    className="flex flex-wrap gap-2 text-sm text-muted-foreground"
                                >
                                    <Link
                                        href={`${base}?section=${section.id}`}
                                    >
                                        {section.name}
                                    </Link>
                                    {ancestors(
                                        inSection,
                                        detail.item.parentId,
                                    ).map((row) => (
                                        <Link
                                            key={row.id}
                                            className="break-words hover:underline"
                                            href={`${base}/${row.id}`}
                                        >
                                            / {row.title}
                                        </Link>
                                    ))}
                                </nav>
                                <KnowledgeDocument
                                    key={detail.item.id}
                                    base={base}
                                    initial={detail.item}
                                    history={detail.history}
                                    rows={inSection}
                                    files={files}
                                    canEdit={canEdit}
                                    editing={query.edit === '1'}
                                />
                                {!detail.item.trashedAt && (
                                    <>
                                        {section.canEdit && (
                                            <KnowledgeCreate
                                                base={base}
                                                sectionId={section.id}
                                                parentId={detail.item.id}
                                            />
                                        )}
                                        {children.length > 0 && (
                                            <ul className="divide-y border-t">
                                                {children.map((row) => (
                                                    <li key={row.id}>
                                                        <Link
                                                            prefetch={false}
                                                            href={`${base}/${row.id}`}
                                                            className="block break-words py-2 text-sm hover:underline"
                                                        >
                                                            {row.title}
                                                        </Link>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                        <KnowledgeTable
                                            rows={table}
                                            base={base}
                                        />
                                    </>
                                )}
                            </>
                        ) : (
                            <>
                                <h2 className="font-semibold">
                                    {view === 'trash'
                                        ? 'Smeće svih prostora'
                                        : 'Nedavno izmijenjeno'}{' '}
                                    · {rows.length}
                                </h2>
                                {!rows.length && (
                                    <p className="text-sm text-muted-foreground">
                                        {view === 'recent'
                                            ? 'Prostor je prazan.'
                                            : 'Nema zapisa.'}
                                    </p>
                                )}
                                <ul className="divide-y">
                                    {rows.map((row) => (
                                        <li key={row.id}>
                                            <Link
                                                prefetch={false}
                                                href={`${base}/${row.id}`}
                                                className="flex flex-wrap items-center justify-between gap-2 rounded py-3 hover:bg-muted"
                                            >
                                                <div className="min-w-0">
                                                    <div className="break-words font-medium [overflow-wrap:anywhere]">
                                                        {row.title}
                                                    </div>
                                                    <div className="break-words text-xs text-muted-foreground">
                                                        {[
                                                            sections.find(
                                                                (s) =>
                                                                    s.id ===
                                                                    row.sectionId,
                                                            )?.name,
                                                            kindLabels[
                                                                row.kind
                                                            ],
                                                            ...row.tags,
                                                        ].join(' · ')}
                                                    </div>
                                                </div>
                                                <time className="text-sm text-muted-foreground">
                                                    {row.updatedAt.toLocaleDateString(
                                                        'hr-HR',
                                                        {
                                                            timeZone:
                                                                'Europe/Zagreb',
                                                        },
                                                    )}
                                                </time>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
