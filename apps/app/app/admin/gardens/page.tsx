import { getGardens } from '@gredice/storage';
import { Card, CardOverflow } from '@gredice/ui/Card';
import { Chip } from '@gredice/ui/Chip';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { TimeFilter } from '../../../components/shared/filters/TimeFilter';
import { auth } from '../../../lib/auth/auth';
import {
    getTimeFilterRange,
    inTimeFilterRange,
} from '../../../lib/utils/timeFilters';
import { GardensTable } from './GardensTable';

export const dynamic = 'force-dynamic';

export default async function GardensPage({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
    await auth(['admin']);
    const params = await searchParams;

    // Get filter parameters
    const fromFilter =
        typeof params.from === 'string' && params.from
            ? params.from
            : 'last-30-days';
    const range = getTimeFilterRange(fromFilter);
    const filteredGardens = (await getGardens()).filter((garden) =>
        inTimeFilterRange(garden.createdAt, range),
    );

    return (
        <Stack spacing={4}>
            <Row spacing={2} className="flex-wrap">
                <TimeFilter />
                <Chip color="primary">Vrtovi: {filteredGardens.length}</Chip>
            </Row>

            <Card>
                <CardOverflow>
                    <GardensTable gardens={filteredGardens} from={fromFilter} />
                </CardOverflow>
            </Card>
        </Stack>
    );
}
