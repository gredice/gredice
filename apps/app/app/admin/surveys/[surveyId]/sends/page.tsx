import { auth } from '../../../../../lib/auth/auth';
import { SurveyAdminWorkspace } from '../../SurveyAdminWorkspace';

export const dynamic = 'force-dynamic';

export default async function SurveySendsPage({
    params,
    searchParams,
}: {
    searchParams: Promise<{ page?: string }>;
    params: Promise<{ surveyId: string }>;
}) {
    await auth(['admin']);
    const { surveyId } = await params;
    return (
        <SurveyAdminWorkspace
            searchParams={searchParams}
            surveyId={surveyId}
            view="sends"
        />
    );
}
