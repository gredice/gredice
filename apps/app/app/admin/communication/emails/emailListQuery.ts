import {
    type EmailListView,
    type EmailStatus,
    emailListViews,
    emailStatusEnum,
    normalizeEmailSearch,
} from '@gredice/storage';
import {
    type ListSearchParams,
    listPage,
    listValue,
} from '../../../../lib/utils/listQuery';

export function emailListQuery(params: ListSearchParams): {
    status: EmailStatus | '';
    page: number;
    q: string;
    view: EmailListView;
} {
    const status = listValue(params.status);
    const view = listValue(params.view);
    return {
        status:
            view === 'issues' && status !== 'failed' && status !== 'bounced'
                ? ''
                : (emailStatusEnum.enumValues.find(
                      (value) => value === status,
                  ) ?? ''),
        page: listPage(params),
        q: normalizeEmailSearch(listValue(params.q)),
        view: emailListViews.find((value) => value === view) ?? '',
    };
}
