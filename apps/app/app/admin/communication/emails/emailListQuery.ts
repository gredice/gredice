import { type EmailStatus, emailStatusEnum } from '@gredice/storage';
import {
    type ListSearchParams,
    listPage,
    listValue,
} from '../../../../lib/utils/listQuery';

export function emailListQuery(params: ListSearchParams): {
    status: EmailStatus | '';
    page: number;
} {
    const status = listValue(params.status);
    return {
        status:
            emailStatusEnum.enumValues.find((value) => value === status) ?? '',
        page: listPage(params),
    };
}
