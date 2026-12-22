import { auth } from '../../../lib/auth/auth';
import { DirectoriesClient } from './DirectoriesClient';

export default async function DirectoriesPage() {
    await auth(['admin']);
    return <DirectoriesClient />;
}
