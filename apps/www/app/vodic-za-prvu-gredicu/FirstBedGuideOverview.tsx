import { Typography } from '@gredice/ui/Typography';
import { FirstBedGuidePlanGrid } from './FirstBedGuidePlanGrid';

/** What the quick planting plan does, beside a schematic of its result. */
export function FirstBedGuideOverview() {
    return (
        <section
            aria-labelledby="first-bed-guide-overview-title"
            className="py-14 sm:py-20"
        >
            <div className="grid gap-6 rounded-2xl border border-tertiary border-b-4 bg-card p-4 sm:p-5 md:grid-cols-2 md:gap-8">
                <div className="flex min-w-0 flex-col justify-center gap-3 px-1 sm:p-3 lg:p-6">
                    <Typography level="body1" semiBold className="text-brand">
                        Brzi plan sadnje
                    </Typography>
                    <Typography
                        id="first-bed-guide-overview-title"
                        level="h3"
                        component="h2"
                    >
                        Što ovaj vodič pokriva
                    </Typography>
                    <Typography level="body1" secondary className="text-pretty">
                        Brzi plan sadnje pomaže ti krenuti bez praznog platna.
                        Aplikacija pita što želiš jesti i kakav ritam brige
                        želiš, predloži nekoliko rasporeda i popuni 12 polja u
                        košari.
                    </Typography>
                    <Typography level="body1" secondary className="text-pretty">
                        Šest polja ostaje prazno za kasnije ručno uređivanje po
                        svome.
                    </Typography>
                </div>
                <div className="flex min-w-0 flex-col justify-center rounded-xl bg-muted p-5 sm:p-7 dark:bg-accent">
                    <FirstBedGuidePlanGrid />
                </div>
            </div>
        </section>
    );
}
