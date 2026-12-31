import type { OperationData } from '@gredice/client';
import { OperationImage } from '@gredice/ui/OperationImage';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { Card } from '../../components/shared/Card';
import { formatPrice } from '../../lib/formatPrice';
import { getOperationPriceAvailability } from '../../lib/operationPricing';
import { KnownPages } from '../../src/KnownPages';
import { getOperationImageViewTransitionName } from './operationViewTransition';

type OperationCardData = Pick<
    OperationData,
    'attributes' | 'id' | 'image' | 'information' | 'prices'
>;

export function OperationCard({
    operation,
    variant = 'default',
}: {
    operation: OperationCardData;
    variant?: 'default' | 'compact';
}) {
    const compact = variant === 'compact';
    const availability = getOperationPriceAvailability(operation);
    return (
        <a
            className="group/operation-card block h-full rounded-xl focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            href={KnownPages.Operation(operation.information.label)}
        >
            <Card
                className={cx(
                    'flex h-full items-start rounded-xl transition-colors group-hover/operation-card:bg-accent group-hover/operation-card:text-accent-foreground',
                    compact ? 'gap-3 px-3 py-2' : 'gap-4 p-4',
                )}
            >
                <span
                    aria-hidden
                    className="public-content-card-view-transition inline-flex shrink-0 motion-safe:transition-transform motion-safe:group-hover/operation-card:scale-105"
                    style={{
                        viewTransitionName: getOperationImageViewTransitionName(
                            operation.id,
                        ),
                    }}
                >
                    <OperationImage
                        variant="game"
                        operation={operation}
                        size={compact ? 48 : 72}
                    />
                </span>
                <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-1 wrap-anywhere">
                    <Typography className="grow" semiBold>
                        {operation.information.label}
                    </Typography>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-sm font-medium text-card-foreground tabular-nums">
                        {availability === 'available'
                            ? formatPrice(operation.prices.perOperation)
                            : availability === 'internal'
                              ? 'Bez naplate'
                              : 'Nije dostupno'}
                    </span>
                    <Typography
                        level="body2"
                        className={cx(
                            'basis-full text-pretty',
                            compact && 'leading-snug',
                        )}
                    >
                        {operation.information.shortDescription}
                    </Typography>
                </div>
            </Card>
        </a>
    );
}
