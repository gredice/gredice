import { ListHeader } from '@gredice/ui/List';
import { SplitView } from '@gredice/ui/SplitView';
import { Stack } from '@gredice/ui/Stack';
import type { ReactNode } from 'react';
import { getOccasionsData } from '../../lib/occasions/getOccasionsData';
import { LegalFilesMenu } from './LegalFilesMenu';
import { OccasionsFilesMenu } from './OccasionsFilesMenu';

export const revalidate = 86400;

export default async function LegalLayout({
    children,
}: {
    children: ReactNode;
}) {
    const occasions = (await getOccasionsData()).map(({ id, information }) => ({
        id,
        name: information.name,
        startDate: information.startDate,
        endDate: information.endDate,
    }));

    return (
        <SplitView minSize={212}>
            <Stack spacing={4} className="px-2 my-2 md:my-24">
                <Stack spacing={2}>
                    <ListHeader header="Legalno" />
                    <LegalFilesMenu />
                </Stack>
                <Stack spacing={2}>
                    <ListHeader header="Natječaji" />
                    <OccasionsFilesMenu occasions={occasions} />
                </Stack>
            </Stack>
            <div className="mb-12 md:mb-24">{children}</div>
        </SplitView>
    );
}
