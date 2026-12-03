import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type { buildRaisedBedOnboardingPlan } from './raisedBedOnboardingPlan';

const euroFormat = new Intl.NumberFormat('hr-HR', {
    currency: 'EUR',
    style: 'currency',
});

const dateFormat = new Intl.DateTimeFormat('hr-HR', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
    year: 'numeric',
});

export function RaisedBedOnboardingPlanSummary({
    plan,
}: {
    plan: ReturnType<typeof buildRaisedBedOnboardingPlan>;
}) {
    return (
        <Stack spacing={2} aria-live="polite">
            <Typography level="body2" semiBold>
                Procjena za plan{' '}
                {plan.estimatedTotal === null
                    ? 'nije dostupna'
                    : euroFormat.format(plan.estimatedTotal)}
            </Typography>
            <Stack spacing={0.5}>
                <Typography level="body2" semiBold>
                    Predloženi termini sjetve
                </Typography>
                <ul className="grid gap-1">
                    {plan.dates.map(({ crops, date, fromCalendar }) => (
                        <li key={`${date.toISOString()}-${fromCalendar}`}>
                            <Typography level="body3" secondary>
                                {dateFormat.format(date)} ·{' '}
                                {fromCalendar
                                    ? 'prema kalendaru biljke'
                                    : 'početni prijedlog'}
                                {plan.dates.length > 1
                                    ? ` (${[...crops].join(', ')})`
                                    : ''}
                            </Typography>
                        </li>
                    ))}
                </ul>
                <Typography level="body3" secondary>
                    Termini su okvirni. Plan možeš urediti u košari prije
                    narudžbe.
                </Typography>
            </Stack>
        </Stack>
    );
}
