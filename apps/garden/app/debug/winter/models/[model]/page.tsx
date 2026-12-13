import { getWinterPreview } from '@gredice/js/winterCollection';
import { notFound } from 'next/navigation';
import {
    SandboxGarden,
    type SandboxQuery,
} from '../../../sandbox/SandboxGarden';

export const instant = false;

export default async function WinterModelPage({
    params,
    searchParams,
}: {
    params: Promise<{ model: string }>;
    searchParams: Promise<SandboxQuery>;
}) {
    const [{ model }, query] = await Promise.all([params, searchParams]);
    const entry = getWinterPreview(model);
    if (!entry) notFound();
    return <SandboxGarden query={query} model={entry.name} />;
}
