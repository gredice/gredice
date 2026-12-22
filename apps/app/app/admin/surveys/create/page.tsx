import { auth } from '../../../../lib/auth/auth';
import { SurveyAdminWorkspace } from '../SurveyAdminWorkspace';

export const dynamic = 'force-dynamic';

export default async function CreateSurveyPage() {
    await auth(['admin']);
    return <SurveyAdminWorkspace view="create" />;
}
