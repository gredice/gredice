import { Card, CardContent } from '@gredice/ui/Card';
import { GameSunflowerIcon } from '@gredice/ui/GameIcons';
import { Stack } from '@gredice/ui/Stack';
import { sunflowerMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import { useCurrentAccount } from '../../hooks/useCurrentAccount';
import { GameCount } from '../../shared-ui/game-motion';
import { GameSectionHeader } from '../../shared-ui/game-pieces/GameSectionHeader';
import { DailyRewardOverview } from '../../shared-ui/sunflowers/DailyRewardOverview';
import { SunflowerPackagesPanel } from '../../shared-ui/sunflowers/SunflowerPackagesPanel';
import { SunflowersList } from '../../shared-ui/sunflowers/SunflowersList';

export function SunflowersTab({
    readOnly = false,
}: {
    readOnly?: boolean;
} = {}) {
    const { data: currentAccount } = useCurrentAccount();
    const balance =
        currentAccount?.sunflowers.amount ?? (readOnly ? 0 : undefined);

    return (
        <Stack spacing={6}>
            <GameSectionHeader icon={<GameSunflowerIcon aria-hidden />}>
                Suncokreti
            </GameSectionHeader>
            <Stack
                spacing={3}
                className="max-h-[calc(100dvh-12rem)] overflow-y-auto pr-1"
            >
                <div className="relative md:mt-0">
                    <span className="absolute text-5xl -top-12 right-6 hidden md:block">
                        <Image
                            src={sunflowerMascotArtwork}
                            alt="Suncokret"
                            className="size-12"
                            width={48}
                            height={48}
                        />
                    </span>
                    <Card className="relative z-10">
                        <CardContent noHeader>
                            <Typography level="body2">
                                Trenutno imaš{' '}
                                <strong>
                                    {balance === undefined ? undefined : (
                                        <GameCount value={String(balance)} />
                                    )}
                                </strong>{' '}
                                suncokreta za korištenje u svom vrtu.
                            </Typography>
                        </CardContent>
                    </Card>
                </div>
                {!readOnly && (
                    <>
                        <Card>
                            <CardContent noHeader>
                                <DailyRewardOverview />
                            </CardContent>
                        </Card>
                        <SunflowerPackagesPanel />
                    </>
                )}
                <div className="rounded-lg text-card-foreground bg-card border shadow-xs p-4">
                    <SunflowersList />
                </div>
            </Stack>
        </Stack>
    );
}
