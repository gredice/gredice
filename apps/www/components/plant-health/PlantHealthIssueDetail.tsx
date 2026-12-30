import { Chip } from '@gredice/ui/Chip';
import {
    GameCloudIcon,
    GameLeafIcon,
    GamePlantDiseaseIcon,
    GamePlantPestIcon,
    GameSearchIcon,
    GameToolsIcon,
} from '@gredice/ui/GameIcons';
import { Markdown } from '@gredice/ui/Markdown';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { PageContributors } from '../community-edits/PageContributors';
import { SectionContributionBar } from '../community-edits/SectionContributionBar';
import { DirectoryHeader } from '../shared/DirectoryHeader';
import { FeedbackModal } from '../shared/feedback/FeedbackModal';
import { PageSectionNav } from '../shared/PageSectionNav';
import { PublicBreadcrumbs } from '../shared/seo/PublicBreadcrumbs';
import { PlantHealthAffectedPlants } from './PlantHealthAffectedPlants';
import { PlantHealthIssueOperations } from './PlantHealthIssueOperations';
import {
    type PlantHealthIssueData,
    type PlantHealthIssueKind,
    plantHealthIssueIndexPath,
    plantHealthIssueKindLabel,
    plantHealthIssueListLabel,
    plantHealthIssueTitle,
} from './plantHealthIssueContent';

export function PlantHealthIssueDetail({
    issue,
    kind,
    path,
}: {
    issue: PlantHealthIssueData;
    kind: PlantHealthIssueKind;
    path: string;
}) {
    const Illustration =
        kind === 'disease' ? GamePlantDiseaseIcon : GamePlantPestIcon;
    const title = plantHealthIssueTitle(issue);
    const affectedPlants = issue.relationships?.affectedPlants ?? [];
    const sources = issue.review?.sources ?? [];
    const entityTypeName = kind === 'disease' ? 'plantDisease' : 'plantPest';
    const editTarget = {
        entityTypeName,
        entityId: issue.id,
        publicPath: path,
        entityName: title,
    } as const;
    const feedbackData = {
        issueId: issue.id,
        issueAlias: title,
        issuePath: path,
        issueKind: plantHealthIssueKindLabel(kind),
    };

    return (
        <Stack spacing={8} className="pb-8">
            <PublicBreadcrumbs
                items={[
                    {
                        label: plantHealthIssueListLabel(kind),
                        href: plantHealthIssueIndexPath(kind),
                    },
                    { label: title },
                ]}
            />
            <DirectoryHeader
                tagline={plantHealthIssueKindLabel(kind)}
                visual={<Illustration aria-hidden className="size-full" />}
                header={title}
                subHeader={issue.information.shortDescription}
            />
            <PageSectionNav
                label="Sadržaj vodiča"
                items={[
                    ...(issue.symptoms?.symptoms
                        ? [
                              {
                                  id: 'simptomi',
                                  label: 'Simptomi',
                                  icon: <GameSearchIcon aria-hidden />,
                              },
                          ]
                        : []),
                    ...(issue.conditions?.favorableConditions
                        ? [
                              {
                                  id: 'uvjeti',
                                  label: 'Uvjeti',
                                  icon: <GameCloudIcon aria-hidden />,
                              },
                          ]
                        : []),
                    {
                        id: 'radnje',
                        label: 'Preporučene radnje',
                        icon: <GameToolsIcon aria-hidden />,
                    },
                    {
                        id: 'biljke',
                        label: 'Pogođene biljke',
                        icon: <GameLeafIcon aria-hidden />,
                    },
                ]}
            />
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)] lg:gap-12">
                <Stack spacing={8} className="min-w-0">
                    <Stack spacing={3} className="max-w-2xl">
                        {issue.information.description && (
                            <Markdown size="md">
                                {issue.information.description}
                            </Markdown>
                        )}
                        <SectionContributionBar
                            feedback={{
                                topic: `www/plant-health/${kind}/overview`,
                                data: feedbackData,
                            }}
                            edit={{
                                ...editTarget,
                                sectionKey: 'overview',
                                sectionLabel: 'Pregled',
                            }}
                        />
                    </Stack>
                    {issue.symptoms?.symptoms && (
                        <Stack
                            id="simptomi"
                            spacing={3}
                            className="max-w-2xl scroll-mt-24"
                        >
                            <Typography level="h2" className="text-2xl">
                                Simptomi
                            </Typography>
                            <Markdown size="md">
                                {issue.symptoms.symptoms}
                            </Markdown>
                            <SectionContributionBar
                                feedback={{
                                    topic: `www/plant-health/${kind}/symptoms`,
                                    data: feedbackData,
                                }}
                                edit={{
                                    ...editTarget,
                                    sectionKey: 'symptoms',
                                    sectionLabel: 'Simptomi',
                                }}
                            />
                        </Stack>
                    )}
                    {issue.conditions?.favorableConditions && (
                        <Stack
                            id="uvjeti"
                            spacing={3}
                            className="max-w-2xl scroll-mt-24"
                        >
                            <Typography level="h2" className="text-2xl">
                                Uvjeti
                            </Typography>
                            <Markdown size="md">
                                {issue.conditions.favorableConditions}
                            </Markdown>
                            {issue.conditions.severity && (
                                <Typography level="body2" secondary>
                                    Ozbiljnost: {issue.conditions.severity}
                                </Typography>
                            )}
                            <SectionContributionBar
                                feedback={{
                                    topic: `www/plant-health/${kind}/conditions`,
                                    data: feedbackData,
                                }}
                                edit={{
                                    ...editTarget,
                                    sectionKey: 'conditions',
                                    sectionLabel: 'Uvjeti',
                                }}
                            />
                        </Stack>
                    )}
                    <Stack id="radnje" spacing={3} className="scroll-mt-24">
                        <Typography level="h2" className="text-2xl">
                            Preporučene radnje
                        </Typography>
                        <PlantHealthIssueOperations
                            operations={issue.operations}
                        />
                        <SectionContributionBar
                            feedback={{
                                topic: `www/plant-health/${kind}/operations`,
                                data: feedbackData,
                            }}
                            edit={{
                                ...editTarget,
                                sectionKey: 'operations',
                                sectionLabel: 'Preporučene radnje',
                            }}
                        />
                    </Stack>
                </Stack>
                <Stack id="biljke" spacing={6} className="min-w-0 scroll-mt-24">
                    <PlantHealthAffectedPlants
                        plants={affectedPlants}
                        entityId={issue.id}
                        entityName={title}
                        entityTypeName={entityTypeName}
                        publicPath={path}
                    />
                    {sources.length > 0 && (
                        <Stack spacing={2}>
                            <Typography level="h2" className="text-2xl">
                                Izvori
                            </Typography>
                            <Row spacing={2} className="flex-wrap">
                                {sources.map((source) => (
                                    <Chip
                                        key={`${source.label}-${source.url}`}
                                        color="neutral"
                                        className="rounded-xl whitespace-normal wrap-anywhere"
                                        href={source.url}
                                    >
                                        {source.label}
                                    </Chip>
                                ))}
                            </Row>
                        </Stack>
                    )}
                </Stack>
            </div>
            <PageContributors edit={editTarget} />
            <Row spacing={4}>
                <Typography level="body1">
                    Jesu li ti informacije o ovoj temi korisne?
                </Typography>
                <FeedbackModal
                    topic={`www/plant-health/${kind}`}
                    data={feedbackData}
                />
            </Row>
        </Stack>
    );
}
