import { redirect } from 'next/navigation';
import { auth } from '../../../lib/auth/auth';
import { SurveyAdminWorkspace } from './SurveyAdminWorkspace';
import {
    buildLegacySurveyWorkspaceRedirect,
    type LegacySurveyWorkspaceSearchParams,
} from './surveyWorkspaceQuery';

export const dynamic = 'force-dynamic';

export default async function SurveysPage({
    searchParams,
}: {
    searchParams: Promise<LegacySurveyWorkspaceSearchParams>;
}) {
    await auth(['admin']);
    const params = await searchParams;
    const legacyRedirect = buildLegacySurveyWorkspaceRedirect(params);
    if (legacyRedirect) {
        redirect(legacyRedirect);
    }

    return (
        <SurveyAdminWorkspace
            searchParams={Promise.resolve(params)}
            view="index"
        />
    );
}
