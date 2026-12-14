import { SurveyResponseClient } from './SurveyResponseClient';

export async function SurveyResponse({
    params,
}: {
    params: Promise<{ assignmentId: string }>;
}) {
    const { assignmentId } = await params;

    return (
        <SurveyResponseClient key={assignmentId} assignmentId={assignmentId} />
    );
}
