import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { SurveyCreateView } from '../app/admin/surveys/SurveyCreateView';
import { SurveyDesignView } from '../app/admin/surveys/SurveyDesignView';
import { SurveyIndexView } from '../app/admin/surveys/SurveyIndexView';
import { SurveyResponseList } from '../app/admin/surveys/SurveyResponseList';
import { parseSurveyResponseQuery } from '../app/admin/surveys/surveyResponseQuery';
import { KnownPages } from '../src/KnownPages';
import { AdminDashboardHeaderFrame } from './AdminDashboardHeaderFrame';
import { surveyDetails, surveyResults } from './surveyPagesData';

const views = {
    create: {
        path: KnownPages.SurveyCreate,
        content: <SurveyCreateView />,
    },
    design: {
        path: KnownPages.SurveyDesign(surveyDetails.survey.id),
        content: (
            <SurveyDesignView
                details={surveyDetails}
                editGroup={surveyDetails.questionGroups[0]}
                previewGroup={null}
                sourceGroup={null}
            />
        ),
    },
    index: {
        path: KnownPages.Surveys,
        content: <SurveyIndexView params={{}} surveys={[]} />,
    },
    responses: {
        path: KnownPages.SurveyResponses(surveyDetails.survey.id),
        content: (
            <SurveyResponseList
                query={parseSurveyResponseQuery({})}
                results={surveyResults}
            />
        ),
    },
};

/** The survey pages on made-up data, with a menu link beside them. */
export function SurveyPagesHarness({ view }: { view: keyof typeof views }) {
    const { content, path } = views[view];

    return (
        <PathnameContext.Provider value={path}>
            <AdminDashboardHeaderFrame>
                <a href={KnownPages.Inventory}>Zalihe</a>
                {content}
            </AdminDashboardHeaderFrame>
        </PathnameContext.Provider>
    );
}
