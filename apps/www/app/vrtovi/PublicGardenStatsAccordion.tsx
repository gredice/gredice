import { Accordion } from '@gredice/ui/Accordion';
import { GameSunflowerIcon } from '@gredice/ui/GameIcons';
import { LayoutGrid, Ruler } from '@gredice/ui/icons';
import { SunflowerText } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import type { ReactNode } from 'react';
import {
    formatGardenAreaSquareMeters,
    formatGardenNumber,
    formatGardenSunflowerPrice,
    type PublicGardenStats,
} from './publicGardenFormatting';

export function PublicGardenStatsAccordion({
    stats,
    onOpen,
    fallback,
}: {
    stats?: PublicGardenStats;
    onOpen?: () => void;
    fallback?: ReactNode;
}) {
    const statItems = stats
        ? [
              {
                  id: 'area',
                  icon: Ruler,
                  label: 'Površina',
                  value: formatGardenAreaSquareMeters(stats.areaSquareMeters),
              },
              {
                  id: 'blocks',
                  icon: LayoutGrid,
                  label: 'Blokova',
                  value: formatGardenNumber(stats.blockCount),
              },
              {
                  id: 'sunflowers',
                  icon: GameSunflowerIcon,
                  label: 'Cijena blokova',
                  value: formatGardenSunflowerPrice(stats.totalSunflowerPrice),
              },
          ]
        : null;

    return (
        <div className="border-t px-2 sm:px-3">
            <Accordion
                variant="plain"
                className="rounded-none"
                onOpenChanged={(_, open) => {
                    if (open) onOpen?.();
                }}
            >
                <div className="min-w-0">
                    <Typography level="body2" className="font-medium">
                        Statistika vrta
                    </Typography>
                    <Typography level="body3" className="text-muted-foreground">
                        Površina, blokovi i suncokreti
                    </Typography>
                </div>
                {statItems ? (
                    <div className="grid gap-2 sm:grid-cols-3">
                        {statItems.map(({ icon: Icon, id, label, value }) => (
                            <div
                                className="flex min-w-0 items-start gap-3 rounded-md bg-muted/40 p-3"
                                key={id}
                            >
                                <Icon
                                    aria-hidden
                                    className={
                                        id === 'sunflowers'
                                            ? 'size-5 shrink-0'
                                            : 'mt-0.5 size-4 shrink-0 text-primary'
                                    }
                                />
                                <div className="min-w-0">
                                    <Typography
                                        level="body3"
                                        className="text-muted-foreground"
                                    >
                                        {label}
                                    </Typography>
                                    <Typography
                                        level="body2"
                                        className="truncate font-medium"
                                    >
                                        <SunflowerText>{value}</SunflowerText>
                                    </Typography>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div>{fallback}</div>
                )}
            </Accordion>
        </div>
    );
}
