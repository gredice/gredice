import {
    type EmailStatus,
    emailListViews,
    emailStatusEnum,
} from '@gredice/storage';
import {
    type ListSearchParams,
    listPage,
    listValue,
} from '../../../../lib/utils/listQuery';

export function isSearchId(id: string) {
    return /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
        id,
    );
}

export function emailViews(value: string) {
    const requested = value.split(',');
    return emailListViews.filter((item) => requested.includes(item));
}

export function emailListQuery(params: ListSearchParams): {
    status: EmailStatus | '';
    page: number;
    search: string;
    view: string;
} {
    const status = listValue(params.status);
    const search = listValue(params.search);
    const views = emailViews(listValue(params.view));
    return {
        status:
            views.includes('issues') &&
            status !== 'failed' &&
            status !== 'bounced'
                ? ''
                : (emailStatusEnum.enumValues.find(
                      (value) => value === status,
                  ) ?? ''),
        page: listPage(params),
        search: isSearchId(search) ? search : '',
        view: views.join(','),
    };
}
