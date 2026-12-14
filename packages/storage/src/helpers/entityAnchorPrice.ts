import { type AnchorPrice, serviceAnchorDate } from '@gredice/js/pricing';
import { getTimeZoneDateKey } from './timezoneUtils';

type Revision = {
    action: string;
    previousValue: string | null;
    nextValue: string | null;
    previousState: string | null;
    nextState: string | null;
    createdAt: Date;
};

function price(value: string | null) {
    if (value === null || value.trim() === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** Both statutory reference dates fall in Zagreb summer time (UTC+02). */
export function anchorDateCutoff(date: string) {
    if (date !== '2026-09-10' && date !== '2025-05-02') {
        throw new Error('Unsupported anchor price reference date');
    }
    return new Date(new Date(`${date}T00:00:00+02:00`).getTime() + 86_400_000);
}

type PriceHistory = {
    now: Date;
    entity: {
        createdAt: Date;
        updatedAt?: Date;
        publishedAt: Date | null;
        state: string;
    };
    value:
        | { value: string | null; createdAt: Date; updatedAt: Date }
        | undefined;
    revisions: ReadonlyArray<Revision>;
};

/** Revisions must be ordered by createdAt DESC, id DESC. Never infer a
 * historical price from a current value that has no dated evidence. */
export function resolveEntityAnchorPrice(
    history: PriceHistory & { date: string },
): AnchorPrice | null {
    const { date, now, entity, revisions } = history;
    const cutoff = anchorDateCutoff(date);
    if (now < cutoff || entity.createdAt >= cutoff) return null;

    const stateRevisions = revisions.filter(
        (revision) =>
            ['entity.state_changed', 'entity.updated'].includes(
                revision.action,
            ) &&
            revision.previousState !== null &&
            revision.nextState !== null,
    );
    const stateBefore = stateRevisions.find((r) => r.createdAt < cutoff);
    const stateAfter = stateRevisions
        .filter((r) => r.createdAt >= cutoff)
        .at(-1);
    const state = stateAfter
        ? stateAfter.previousState
        : stateBefore
          ? stateBefore.nextState
          : (entity.publishedAt && entity.publishedAt < cutoff) ||
              (entity.publishedAt === null &&
                  entity.updatedAt &&
                  entity.updatedAt < cutoff)
            ? entity.state
            : null;
    if (state !== 'published') return null;

    return regularPriceBefore(history, cutoff, date);
}

/** NN 132/2026-1583, art. 3(1, 4–5). Directory prices are regular prices.
 * Separate checkout discounts and the rolling minimum are never inputs. */
export function resolveServiceBasePrice(history: PriceHistory) {
    const reference = resolveEntityAnchorPrice({
        ...history,
        date: serviceAnchorDate,
    });
    if (reference) return reference;

    // publishedAt can be overwritten on every save. An earlier published
    // state rules out treating a later return to the catalog as a launch.
    const first = history.revisions.findLast(
        (revision) =>
            revision.previousState === 'published' ||
            revision.nextState === 'published',
    );
    if (
        !first ||
        first.action !== 'entity.state_changed' ||
        first.previousState !== 'draft' ||
        first.nextState !== 'published' ||
        first.createdAt < anchorDateCutoff(serviceAnchorDate) ||
        first.createdAt < history.entity.createdAt ||
        first.createdAt > history.now ||
        (history.value && history.value.createdAt > first.createdAt)
    ) {
        return null;
    }

    // Include the publication instant, without picking up later edits that day.
    return regularPriceBefore(
        history,
        new Date(first.createdAt.getTime() + 1),
        getTimeZoneDateKey(first.createdAt, 'Europe/Zagreb'),
    );
}

function regularPriceBefore(
    { revisions, value }: PriceHistory,
    cutoff: Date,
    date: string,
): AnchorPrice | null {
    const priceRevisions = revisions.filter((revision) =>
        [
            'attribute.created',
            'attribute.updated',
            'attribute.deleted',
        ].includes(revision.action),
    );
    const after = priceRevisions.filter((r) => r.createdAt >= cutoff).at(-1);
    const before = priceRevisions.find((r) => r.createdAt < cutoff);
    const amount = after
        ? price(after.previousValue)
        : before
          ? price(before.nextValue)
          : value && value.createdAt < cutoff && value.updatedAt < cutoff
            ? price(value.value)
            : null;
    return amount === null ? null : { price: amount, date };
}
