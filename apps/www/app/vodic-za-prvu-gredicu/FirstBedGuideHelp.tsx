import { Button } from '@gredice/ui/Button';
import { Typography } from '@gredice/ui/Typography';
import { PublicGardenIllustration } from '../../components/visuals/PublicGardenIllustration';
import { KnownPages } from '../../src/KnownPages';

/** What to do when the guide gets in the way, framed like the location card. */
export function FirstBedGuideHelp() {
    return (
        <section
            aria-labelledby="first-bed-guide-help-title"
            className="py-14 sm:py-20"
        >
            <div className="grid gap-6 rounded-2xl border border-tertiary border-b-4 bg-card p-4 sm:p-5 md:grid-cols-2 md:gap-8">
                <div className="flex min-w-0 flex-col justify-center gap-3 px-1 sm:p-3 lg:p-6">
                    <Typography level="body1" semiBold className="text-brand">
                        U svom ritmu
                    </Typography>
                    <Typography
                        id="first-bed-guide-help-title"
                        level="h3"
                        component="h2"
                    >
                        Ako zapneš
                    </Typography>
                    <Typography level="body1" secondary className="text-pretty">
                        Uvodni vodič možeš preskočiti ili zatvoriti u bilo kojem
                        trenutku. Tvoj vrt ostaje dostupan, a prazna polja možeš
                        urediti ručno iz prikaza gredice izbliza kada ti bude
                        odgovaralo.
                    </Typography>
                    <div className="mt-2 flex flex-wrap gap-3">
                        <Button href={KnownPages.GardenApp}>
                            Nastavi u vrtu
                        </Button>
                        <Button
                            href={KnownPages.RaisedBeds}
                            variant="outlined"
                            color="neutral"
                            className="bg-background text-primary"
                        >
                            Više o gredicama
                        </Button>
                    </div>
                </div>
                <div className="flex min-h-56 items-center justify-center rounded-xl bg-muted p-5 dark:bg-accent">
                    <PublicGardenIllustration kind="care" className="size-48" />
                </div>
            </div>
        </section>
    );
}
