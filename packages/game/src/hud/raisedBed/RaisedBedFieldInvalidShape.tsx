import { BlockImage } from '@gredice/ui/BlockImage';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { RaisedBedCard } from './RaisedBedCard';

export function RaisedBedFieldInvalidShape() {
    return (
        <div className="flex flex-col mt-4 items-center h-full">
            <Stack spacing={2}>
                <RaisedBedCard className="px-4 py-3">
                    <Stack spacing={1}>
                        <Typography
                            level="h5"
                            center
                            className="font-extrabold text-foreground"
                        >
                            Nevaljan oblik gredice
                        </Typography>
                        <Typography
                            level="body2"
                            center
                            className="text-balance text-foreground/80"
                        >
                            Gredice trenutno mogu biti samo u obliku 1x2 ili
                            2x1.
                        </Typography>
                    </Stack>
                </RaisedBedCard>
                <div className="relative left-14">
                    <BlockImage
                        blockName="Raised_Bed"
                        width={144}
                        height={144}
                        className="size-36 absolute"
                    />
                    <BlockImage
                        blockName="Raised_Bed"
                        width={144}
                        height={144}
                        className="size-36 absolute left-[60px] top-[33px]"
                    />
                </div>
            </Stack>
        </div>
    );
}
