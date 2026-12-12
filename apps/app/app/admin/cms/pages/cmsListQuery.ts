import { isCmsPageContentKind, isCmsPageState } from '@gredice/storage';
import {
    type ListSearchParams,
    listValue,
} from '../../../../lib/utils/listQuery';

export function cmsListQuery(params: ListSearchParams) {
    const state = listValue(params.state);
    const kind = listValue(params.kind);
    return {
        q: listValue(params.q).trim(),
        state: isCmsPageState(state) ? state : '',
        kind: isCmsPageContentKind(kind) ? kind : '',
    };
}

export type CmsListQuery = ReturnType<typeof cmsListQuery>;
