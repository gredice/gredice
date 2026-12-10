import { NavigatingButton } from '@gredice/ui/NavigatingButton';
import { Typography } from '@gredice/ui/Typography';
import { KnownPages } from '../../src/KnownPages';
import { raisedBedBilling } from '../../src/raisedBedBilling';

/** What setting up the first bed and any additional bed costs. */
export function RaisedBedBilling() {
    return (
        <section aria-labelledby="raised-bed-billing-title">
            <div className="grid gap-6 rounded-2xl border border-tertiary border-b-4 bg-card p-5 sm:p-7 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-center lg:gap-10">
                <div className="flex min-w-0 flex-col items-start gap-3">
                    <Typography level="body1" semiBold className="text-brand">
                        Prva i dodatna gredica
                    </Typography>
                    <Typography
                        id="raised-bed-billing-title"
                        level="h3"
                        component="h2"
                    >
                        {raisedBedBilling.heading}
                    </Typography>
                    <NavigatingButton
                        variant="link"
                        className="w-fit"
                        href={KnownPages.Pricing}
                    >
                        Pogledaj cjenik
                    </NavigatingButton>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                    <Typography
                        level="body1"
                        className="rounded-xl bg-muted p-5 text-pretty dark:bg-accent"
                    >
                        {raisedBedBilling.starter}
                    </Typography>
                    <Typography
                        level="body1"
                        className="rounded-xl bg-muted p-5 text-pretty dark:bg-accent"
                    >
                        {raisedBedBilling.additional}
                    </Typography>
                </div>
            </div>
        </section>
    );
}
