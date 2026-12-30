import { croatianPlural } from '@gredice/js/i18n';
import {
    GamePlantDiseaseIcon,
    GamePlantPestIcon,
    GameToolsIcon,
} from '@gredice/ui/GameIcons';
import { ArrowRight } from '@gredice/ui/icons';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { Typography } from '@gredice/ui/Typography';
import type { Route } from 'next';
import Link from 'next/link';
import { Card } from '../shared/Card';
import {
    type PlantHealthIssueData,
    type PlantHealthIssueKind,
    plantHealthIssueKindLabel,
} from './plantHealthIssueContent';

export type PlantHealthIssueCardData = {
    id: number;
    href: Route;
    title: string;
    kind: PlantHealthIssueKind;
    shortDescription?: string | null;
    symptoms?: string | null;
    affectedPlants?: PlantHealthIssueData['relationships']['affectedPlants'];
    operationCount?: number;
};

export function PlantHealthIssueCard({
    issue,
}: {
    issue: PlantHealthIssueCardData;
}) {
    const Icon =
        issue.kind === 'disease' ? GamePlantDiseaseIcon : GamePlantPestIcon;
    const plants = issue.affectedPlants ?? [];
    const operationCount = issue.operationCount ?? 0;

    return (
        <Link
            href={issue.href}
            prefetch={false}
            className="group min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
            <Card className="flex h-full flex-col gap-3 rounded-xl p-4 transition-colors group-hover:border-brand/50 group-hover:bg-accent">
                <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                        {!issue.affectedPlants && (
                            <span className="mb-1 flex items-center gap-1.5 text-sm text-secondary-foreground">
                                <Icon aria-hidden className="size-6" />
                                {plantHealthIssueKindLabel(issue.kind)}
                            </span>
                        )}
                        <Typography
                            level="h2"
                            className="text-xl wrap-anywhere"
                        >
                            {issue.title}
                        </Typography>
                    </div>
                    <ArrowRight
                        aria-hidden
                        className="mt-1 size-4 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:group-hover:translate-x-1"
                    />
                </div>
                {issue.shortDescription && (
                    <Typography
                        level="body2"
                        className="text-pretty wrap-anywhere"
                    >
                        {issue.shortDescription}
                    </Typography>
                )}
                {(plants.length > 0 || operationCount > 0) && (
                    <div className="mt-auto flex flex-col gap-2 border-t pt-3 text-sm text-secondary-foreground">
                        {plants.length > 0 && (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span className="sr-only">Pogođene biljke</span>
                                {plants.slice(0, 3).map((plant) => (
                                    <span
                                        key={plant.id}
                                        className="inline-flex min-w-0 items-center gap-1.5 wrap-anywhere"
                                    >
                                        {plant.image?.cover?.url && (
                                            <PlantOrSortImage
                                                plant={plant}
                                                alt=""
                                                width={28}
                                                height={28}
                                                className="size-7 shrink-0 object-contain"
                                            />
                                        )}
                                        {plant.name}
                                    </span>
                                ))}
                                {plants.length > 3 && (
                                    <span>+{plants.length - 3}</span>
                                )}
                            </div>
                        )}
                        {operationCount > 0 && (
                            <span className="inline-flex items-center gap-1.5">
                                <GameToolsIcon
                                    aria-hidden
                                    className="size-5 shrink-0"
                                />
                                {operationCount}{' '}
                                {croatianPlural(operationCount, {
                                    one: 'preporučena radnja',
                                    few: 'preporučene radnje',
                                    many: 'preporučenih radnji',
                                })}
                            </span>
                        )}
                    </div>
                )}
            </Card>
        </Link>
    );
}
