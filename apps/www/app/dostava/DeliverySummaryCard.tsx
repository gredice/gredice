import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { LandingCheckItem } from '../../components/landing/LandingCheckItem';
import { KnownPages } from '../../src/KnownPages';
import {
    deliverySummaryFacts,
    deliverySummaryHeading,
    deliverySummaryHeadingId,
    deliverySummaryLead,
} from './deliverySummary';

/** The quotable "Gredice ukratko" summary, kept near the top of the page. */
export function DeliverySummaryCard() {
    return (
        <section
            aria-labelledby={deliverySummaryHeadingId}
            className="py-14 sm:py-20"
        >
            <div className="grid gap-6 rounded-2xl border border-tertiary border-b-4 bg-card p-4 sm:p-5 md:grid-cols-2 md:gap-8">
                <div className="flex min-w-0 flex-col justify-center gap-3 px-1 sm:p-3 lg:p-6">
                    <Typography level="body1" semiBold className="text-brand">
                        Digitalni vrt u Zagrebu i šire
                    </Typography>
                    <Typography
                        id={deliverySummaryHeadingId}
                        level="h3"
                        component="h2"
                    >
                        {deliverySummaryHeading}
                    </Typography>
                    <Typography level="body1" secondary className="text-pretty">
                        {deliverySummaryLead}
                    </Typography>
                    <Typography level="body1" secondary className="text-pretty">
                        Ako tek upoznaješ Gredice, pročitaj kako funkcionira{' '}
                        <Link
                            href={KnownPages.DeliveryZagreb}
                            className="underline underline-offset-4"
                        >
                            dostava svježeg povrća u Zagrebu iz tvoje vlastite
                            gredice
                        </Link>
                        .
                    </Typography>
                </div>
                <ul className="m-0 flex list-none flex-col justify-center gap-3 rounded-xl bg-muted p-5 sm:p-7 dark:bg-accent">
                    {deliverySummaryFacts.map((fact) => (
                        <LandingCheckItem key={fact}>{fact}</LandingCheckItem>
                    ))}
                </ul>
            </div>
        </section>
    );
}
