import { winterGardens } from '@gredice/game';
import { SandboxGarden, type SandboxQuery } from './SandboxGarden';

export const instant = false;

export default async function DebugSandboxPage({
    searchParams,
}: {
    searchParams: Promise<SandboxQuery>;
}) {
    const query = await searchParams;
    // Keep saved links to the original winter previews working.
    const garden = winterGardens.find(({ id }) => id === query.winter);
    return <SandboxGarden query={query} garden={garden?.id} />;
}
