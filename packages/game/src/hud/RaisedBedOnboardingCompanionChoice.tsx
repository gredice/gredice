import { Button } from '@gredice/ui/Button';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { gameCandyClassName } from '../shared-ui/game-pieces/GamePieces';
import type { getRaisedBedOnboardingCompanions } from './raisedBedOnboardingLayouts';

export function RaisedBedOnboardingCompanionChoice({
    options,
    selectedSortId,
    onChange,
}: {
    options: ReturnType<typeof getRaisedBedOnboardingCompanions>;
    selectedSortId: number | null;
    onChange: (sortId: number | null) => void;
}) {
    const firstOption = options[0];
    if (!firstOption) {
        return null;
    }

    return (
        <Stack spacing={2}>
            <Typography level="body2" semiBold>
                Odaberi biljku za polje {firstOption.positionIndex + 1}{' '}
                (neobavezno)
            </Typography>
            <div className="grid gap-2">
                {options.map(({ cropDetails, companionNames }) => {
                    const selected = selectedSortId === cropDetails.sortId;
                    return (
                        <Button
                            aria-pressed={selected}
                            className={gameCandyClassName(
                                'h-auto min-h-11 justify-start p-2 text-left whitespace-normal',
                            )}
                            data-tone={selected ? 'grass' : 'cream'}
                            key={cropDetails.sortId}
                            onClick={() =>
                                onChange(selected ? null : cropDetails.sortId)
                            }
                            variant="plain"
                        >
                            <PlantOrSortImage
                                alt=""
                                className="size-8 shrink-0"
                                height={32}
                                plantSort={cropDetails.sort}
                                width={32}
                            />
                            <span>
                                <span className="block">
                                    {cropDetails.sortName}
                                </span>
                                <span className="block text-xs font-medium">
                                    Dobro uz {companionNames.join(', ')}
                                </span>
                            </span>
                        </Button>
                    );
                })}
            </div>
            {selectedSortId !== null && (
                <Button
                    className="min-h-11 self-start"
                    onClick={() => onChange(null)}
                    variant="plain"
                >
                    Ostavi polje prazno
                </Button>
            )}
        </Stack>
    );
}
