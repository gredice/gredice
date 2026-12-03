import { dayKeyToUtcDate, timeZoneDayKey } from '@gredice/js/dates';
import { getEffectiveEurPrice } from '../utils/sunflowerPricing';
import { gardenOperationsTimeZone } from './gardenOperationsDayGrouping';
import { isDateWithinCalendarRange } from './raisedBed/greenhouseSowingRecommendation';
import type {
    RaisedBedOnboardingPlanPlacement,
    RaisedBedOnboardingPlantSortCandidate,
} from './raisedBedOnboardingLayouts';

export function raisedBedOnboardingFirstDraftDate(today = new Date()) {
    // Choose tomorrow on the garden calendar, then encode it for the cart.
    const dayKey = timeZoneDayKey(today, gardenOperationsTimeZone);
    const calendarDay = dayKeyToUtcDate(dayKey) ?? today;
    return new Date(
        Date.UTC(
            calendarDay.getUTCFullYear(),
            calendarDay.getUTCMonth(),
            calendarDay.getUTCDate() + 1,
        ),
    );
}

function proposedDate(
    sort: RaisedBedOnboardingPlantSortCandidate,
    firstDraftDate: Date,
) {
    const sowingCalendar = sort.information.plant.calendar?.sowing ?? [];
    if (sowingCalendar.length > 0) {
        const year = firstDraftDate.getUTCFullYear();
        const month = firstDraftDate.getUTCMonth();
        const day = firstDraftDate.getUTCDate();
        const firstLocalDay = new Date(year, month, day);
        // Use the same proposal horizon as the ordinary plant picker.
        const lastLocalDay = new Date(year, month + 3, day);
        for (
            let date = firstLocalDay;
            date <= lastLocalDay;
            date = new Date(
                date.getFullYear(),
                date.getMonth(),
                date.getDate() + 1,
            )
        ) {
            if (
                sowingCalendar.some((period) =>
                    isDateWithinCalendarRange(date, period),
                )
            ) {
                return {
                    scheduledDate: new Date(
                        Date.UTC(
                            date.getFullYear(),
                            date.getMonth(),
                            date.getDate(),
                        ),
                    ).toISOString(),
                    fromCalendar: true,
                };
            }
        }
    }

    return { scheduledDate: firstDraftDate.toISOString(), fromCalendar: false };
}

export function buildRaisedBedOnboardingPlan(
    placements: RaisedBedOnboardingPlanPlacement[],
    firstDraftDate: Date,
) {
    let total = 0;
    let hasMissingPrice = false;
    const dates = new Map<
        string,
        { crops: Set<string>; date: Date; fromCalendar: boolean }
    >();
    const sortProposals = new Map<number, ReturnType<typeof proposedDate>>();
    const scheduledPlacements = placements.map((placement) => {
        const { sort, label } = placement.cropDetails;
        const plantPrices = sort.information.plant.prices;
        const price =
            sort.prices?.perOperation ??
            sort.prices?.perPlant ??
            plantPrices?.perOperation ??
            plantPrices?.perPlant;
        if (typeof price !== 'number' || !Number.isFinite(price)) {
            hasMissingPrice = true;
        } else {
            total += getEffectiveEurPrice({ price });
        }
        const proposal =
            sortProposals.get(sort.id) ?? proposedDate(sort, firstDraftDate);
        sortProposals.set(sort.id, proposal);
        const { scheduledDate, fromCalendar } = proposal;
        const key = `${scheduledDate}-${fromCalendar}`;
        const existing = dates.get(key);
        if (existing) {
            existing.crops.add(label);
        } else {
            dates.set(key, {
                crops: new Set([label]),
                date: new Date(scheduledDate),
                fromCalendar,
            });
        }
        return { ...placement, scheduledDate };
    });

    return {
        estimatedTotal: hasMissingPrice ? null : total,
        dates: [...dates.values()].sort(
            (left, right) => left.date.getTime() - right.date.getTime(),
        ),
        placements: scheduledPlacements,
    };
}
