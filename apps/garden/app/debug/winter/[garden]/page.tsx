import { winterGardens } from '@gredice/game';
import { notFound } from 'next/navigation';
import { SandboxGarden, type SandboxQuery } from '../../sandbox/SandboxGarden';

export const instant = false;

export default async function WinterGardenPage({
    params,
    searchParams,
}: {
    params: Promise<{ garden: string }>;
    searchParams: Promise<SandboxQuery>;
}) {
    const [{ garden }, query] = await Promise.all([params, searchParams]);
    const entry = winterGardens.find(({ id }) => id === garden);
    if (!entry) notFound();
    return <SandboxGarden query={query} garden={entry.id} />;
}
