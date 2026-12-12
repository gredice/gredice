import type { AdminFinanceKind } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Chip } from '@gredice/ui/Chip';
import { Typography } from '@gredice/ui/Typography';
import type { ListSearchParams } from '../../../lib/utils/listQuery';
import { financeReturnLink, financeStatus } from './financeQuery';

export function FinanceRecordHeader({
    kind,
    reference,
    status,
    params,
}: {
    kind: AdminFinanceKind;
    reference: string;
    status: string;
    params: ListSearchParams;
}) {
    const origin = financeReturnLink(params, kind);
    return (
        <div className="flex flex-wrap items-center gap-2">
            <Typography
                component="h2"
                level="h5"
                className="min-w-0 [overflow-wrap:anywhere]"
            >
                {reference}
            </Typography>
            <Chip
                size="sm"
                color={
                    ['completed', 'paid', 'confirmed'].includes(status)
                        ? 'success'
                        : 'neutral'
                }
            >
                {financeStatus(kind, status)}
            </Chip>
            {origin && (
                <Button
                    className="ml-auto"
                    size="sm"
                    variant="outlined"
                    href={origin.href}
                >
                    ← {origin.label}
                </Button>
            )}
        </div>
    );
}
