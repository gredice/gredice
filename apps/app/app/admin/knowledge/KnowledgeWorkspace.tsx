import { timeZoneDayKey } from '@gredice/js/dates';
import {
    knowledgeMentionKey,
    listKnowledge,
    listKnowledgeFiles,
    listKnowledgeInbox,
    listKnowledgeMembers,
    listKnowledgePeople,
    listKnowledgeRelations,
    listKnowledgeTable,
    readKnowledge,
    readKnowledgePersonalViews,
} from '@gredice/storage';
import { knowledgePlanner } from '@gredice/storage/knowledge';
import { Breadcrumbs } from '@gredice/ui/Breadcrumbs';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { AdminBreadcrumbLevelSelector } from '../../../components/admin/navigation/AdminBreadcrumbLevelSelector';
import { scopePlanner } from '../projects/boardModel';
import { Projects } from '../projects/Projects';
import { SocialPlanner } from '../social-planner/SocialPlanner';
import {
    duplicateKnowledge,
    loadKnowledgeDatabase,
    moveKnowledge,
    renameKnowledge,
    reorderKnowledge,
    saveKnowledge,
    searchKnowledge,
    trashKnowledge,
} from './actions';
import { DatabaseWorkspace } from './DatabaseWorkspace';
import {
    getPlannerData,
    knowledgeActor,
    knowledgePreferenceScope,
    plannerViewData,
} from './data';
import { databaseFor } from './databaseModel';
import { KnowledgeContextProvider } from './KnowledgeContext';
import { KnowledgeCreate } from './KnowledgeCreate';
import { KnowledgeDocument } from './KnowledgeDocument';
import { KnowledgeFiles } from './KnowledgeFiles';
import { KnowledgeInbox } from './KnowledgeInbox';
import { KnowledgeShell } from './KnowledgeShell';
import {
    adminKnowledgePath,
    ancestors,
    type KnowledgeQuery,
    kindLabels,
    safeRelatedPath,
} from './knowledgeModel';
import { blankKnowledgePage } from './knowledgeNewPage';
import { changePersonalView } from './personalViewActions';
import { SectionSettings } from './SectionSettings';

export async function KnowledgeWorkspace({
    query,
    id,
    adminActor,
}: {
    query: KnowledgeQuery;
    id?: string;
    adminActor?: { userId: string; admin: true };
}) {
    const admin = adminActor !== undefined;
    const actor = adminActor ?? (await knowledgeActor());
    // Shared links use the member route so the same URL works for both roles.
    if (!admin && actor.admin) {
        const target = adminKnowledgePath(query, id);
        if (!target) notFound();
        redirect(target);
    }
    const base = admin ? '/admin/knowledge' : '/knowledge';
    const related = safeRelatedPath(query.related);
    const view = id
        ? 'document'
        : query.view === 'inbox'
          ? 'inbox'
          : query.view === 'files'
            ? 'files'
            : query.view === 'trash'
              ? 'trash'
              : query.view === 'settings' && admin
                ? 'settings'
                : 'recent';
    const [{ sections, items }, saved, notices] = await Promise.all([
        listKnowledge(actor),
        id ? readKnowledge(actor, id) : null,
        view === 'inbox' ? listKnowledgeInbox(actor) : [],
    ]);
    const detail =
        saved ?? (id ? blankKnowledgePage(id, query, sections, items) : null);
    if (id && !detail) notFound();
    const section =
        detail?.section ??
        sections.find((s) => s.id === query.section) ??
        sections.find((s) => items.some((item) => item.sectionId === s.id)) ??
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
    const item = detail?.item;
    const canEdit =
        section.canEdit &&
        (actor.admin || item?.kind === 'page' || item?.kind === 'archive');
    const record = item?.kind === 'archive' && !!item.fields.properties;
    const containerId =
        item?.kind === 'archive'
            ? record
                ? item.parentId
                : item.id
            : item?.fields.linkedDatabaseId;
    const generic =
        containerId &&
        inSection.some(
            (row) => row.id === containerId && row.isDatabase && !row.isPlanner,
        );
    const [files, members, table, container, people, choices, personalViews] =
        await Promise.all([
            view === 'files' || (detail && canEdit)
                ? listKnowledgeFiles(actor, section.id)
                : [],
            view === 'settings' && section.canManage
                ? listKnowledgeMembers(actor, section.id)
                : undefined,
            generic ? listKnowledgeTable(actor, containerId) : [],
            containerId && containerId !== id
                ? readKnowledge(actor, containerId)
                : containerId
                  ? detail
                  : null,
            detail && !detail.item.trashedAt
                ? listKnowledgePeople(actor, section.id)
                : [],
            generic
                ? listKnowledgeRelations(actor, section.id, containerId)
                : [],
            generic && !record && item && !item.trashedAt && item.version > 0
                ? readKnowledgePersonalViews(actor, {
                      sectionId: section.id,
                      databaseId: containerId,
                      hostId: item.id,
                      slot: -1,
                  })
                : [],
        ]);
    const database =
        container?.item.sectionId === section.id &&
        container.item.kind === 'archive' &&
        !container.item.trashedAt &&
        !container.item.fields.properties
            ? container.item
            : undefined;
    const planner = database && knowledgePlanner(database);
    const [scoped, plannerViews] =
        planner && actor.admin && database && !database.trashedAt
            ? await Promise.all([
                  getPlannerData(planner).then((data) =>
                      scopePlanner(data, section.id),
                  ),
                  plannerViewData(actor, section, planner, database),
              ])
            : [];
    const today = timeZoneDayKey(new Date(), 'Europe/Zagreb');
    const siblings = new Map(
        table.map((row) => [row.id, row.fields.properties]),
    );
    const relations = choices.map((row) => ({
        ...row,
        properties: (record && siblings.get(row.id)) || row.properties,
    }));
    const preferenceScope = knowledgePreferenceScope(actor.userId, section.id);
    const trail = detail ? ancestors(inSection, detail.item.parentId) : [];
    const children = detail
        ? inSection.filter(
              (row) =>
                  row.parentId === id &&
                  (row.kind !== 'archive' || row.isDatabase),
          )
        : [];
    return (
        <KnowledgeContextProvider
            mentionTarget={
                query.mention === 'me'
                    ? knowledgeMentionKey(section.id, actor.userId)
                    : undefined
            }
            preferenceScope={preferenceScope}
            base={base}
            rows={inSection}
            sectionId={section.id}
            today={today}
            files={files}
            people={people}
            canEdit={section.canEdit}
            saveAction={saveKnowledge}
            trashAction={trashKnowledge}
            loadDatabaseAction={loadKnowledgeDatabase}
            personalViewAction={changePersonalView}
            currentId={id}
        >
            <div className="ph-no-capture min-w-0">
                <KnowledgeShell
                    key={preferenceScope}
                    preferenceScope={preferenceScope}
                    base={base}
                    sections={sections}
                    section={section}
                    breadcrumbs={
                        admin && detail ? (
                            <Breadcrumbs
                                className="ph-no-capture"
                                items={[
                                    { label: <AdminBreadcrumbLevelSelector /> },
                                    {
                                        label: section.name,
                                        dropdownLabel: (
                                            <span className="ph-no-capture">
                                                {section.name}
                                            </span>
                                        ),
                                        href: `${base}?section=${section.id}`,
                                    },
                                    ...trail.map((parent) => ({
                                        label: parent.title,
                                        dropdownLabel: (
                                            <span className="ph-no-capture">
                                                {parent.title}
                                            </span>
                                        ),
                                        href: `${base}/${parent.id}`,
                                    })),
                                    {
                                        label:
                                            detail.item.title || 'Bez naslova',
                                    },
                                ]}
                            />
                        ) : undefined
                    }
                    selected={id}
                    view={view}
                    rows={inSection}
                    related={related}
                    moveAction={section.canEdit ? moveKnowledge : undefined}
                    reorderAction={
                        section.canEdit ? reorderKnowledge : undefined
                    }
                    commands={
                        section.canEdit
                            ? {
                                  rename: renameKnowledge,
                                  duplicate: duplicateKnowledge,
                                  trash: trashKnowledge,
                              }
                            : undefined
                    }
                    searchAction={searchKnowledge}
                    createSlot={
                        section.canEdit ? (
                            <KnowledgeCreate
                                base={base}
                                sectionId={section.id}
                                related={related}
                            />
                        ) : undefined
                    }
                >
                    <div
                        className={cx(
                            'mx-auto min-w-0 space-y-4 pb-8',
                            detail &&
                                !database &&
                                'max-w-[52rem] has-[[data-knowledge-wide=true]]:max-w-none',
                        )}
                    >
                        {related && view === 'recent' && (
                            <p className="break-all text-sm">
                                Nova stranica sadržavat će vezu na {related}.
                            </p>
                        )}
                        {view === 'inbox' ? (
                            <KnowledgeInbox base={base} notices={notices} />
                        ) : view === 'settings' ? (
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
                                {!admin && (
                                    <nav
                                        aria-label="Nadređene stranice"
                                        className="flex flex-wrap gap-2 text-sm text-muted-foreground"
                                    >
                                        <Link
                                            href={`${base}?section=${section.id}`}
                                        >
                                            {section.name}
                                        </Link>
                                        {trail.map((row) => (
                                            <Link
                                                key={row.id}
                                                className="break-words hover:underline"
                                                href={`${base}/${row.id}`}
                                            >
                                                / {row.title}
                                            </Link>
                                        ))}
                                    </nav>
                                )}
                                <KnowledgeDocument
                                    key={detail.item.id}
                                    base={base}
                                    initial={detail.item}
                                    history={detail.history}
                                    rows={inSection}
                                    files={files}
                                    canEdit={canEdit}
                                    editing={query.edit === '1'}
                                    databaseColumns={
                                        database && record
                                            ? databaseFor(
                                                  database,
                                                  table.length
                                                      ? table
                                                      : [detail.item],
                                              ).columns
                                            : undefined
                                    }
                                    relationRows={
                                        record ? relations : undefined
                                    }
                                />
                                {!detail.item.trashedAt &&
                                    detail.item.version > 0 && (
                                        <>
                                            {database && !record && (
                                                <>
                                                    {database.id !== id && (
                                                        <h2 className="font-semibold">
                                                            <Link
                                                                href={`${base}/${database.id}`}
                                                                className="hover:underline"
                                                            >
                                                                {database.title}{' '}
                                                                ↗
                                                            </Link>
                                                        </h2>
                                                    )}
                                                    {planner === 'project' &&
                                                    scoped ? (
                                                        <Projects
                                                            plannerViews={
                                                                plannerViews
                                                            }
                                                            items={scoped.items}
                                                            sections={
                                                                scoped.sections
                                                            }
                                                            scoped
                                                            today={today}
                                                        />
                                                    ) : planner === 'social' &&
                                                      scoped ? (
                                                        <SocialPlanner
                                                            plannerViews={
                                                                plannerViews
                                                            }
                                                            {...scoped}
                                                            scoped
                                                            today={today}
                                                        />
                                                    ) : !planner ? (
                                                        <DatabaseWorkspace
                                                            initialPersonalViews={
                                                                personalViews
                                                            }
                                                            linkedView={
                                                                typeof query.dbView ===
                                                                'string'
                                                                    ? query.dbView
                                                                    : undefined
                                                            }
                                                            embedded={
                                                                database.id !==
                                                                id
                                                            }
                                                            key={`${preferenceScope}:${id}:${database.id}`}
                                                            parent={database}
                                                            initialRows={table}
                                                            canEdit={
                                                                section.canEdit
                                                            }
                                                            base={base}
                                                            relations={
                                                                relations
                                                            }
                                                            today={today}
                                                            saveAction={
                                                                saveKnowledge
                                                            }
                                                            trashAction={
                                                                trashKnowledge
                                                            }
                                                        />
                                                    ) : null}
                                                </>
                                            )}
                                            {item?.fields.linkedDatabaseId &&
                                                !database && (
                                                    <p className="text-sm text-muted-foreground">
                                                        Povezana baza više nije
                                                        dostupna.
                                                    </p>
                                                )}
                                            {section.canEdit && !database && (
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <KnowledgeCreate
                                                        base={base}
                                                        sectionId={section.id}
                                                        parentId={
                                                            detail.item.id
                                                        }
                                                    />
                                                </div>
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
                    </div>
                </KnowledgeShell>
            </div>
        </KnowledgeContextProvider>
    );
}
