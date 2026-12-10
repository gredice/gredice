import { MapPin } from '@gredice/ui/icons';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';

/** Where the bed grows, framed like the landing's "Upoznaj OPG" card. */
export function RaisedBedLocation() {
    return (
        <section
            aria-labelledby="raised-bed-location-title"
            className="py-14 sm:py-20"
        >
            <div className="grid gap-6 rounded-2xl border border-tertiary border-b-4 bg-card p-4 sm:p-5 md:grid-cols-2 md:gap-8">
                <div className="flex min-w-0 flex-col justify-center gap-3 px-1 sm:p-3 lg:p-6">
                    <Typography level="body1" semiBold className="text-brand">
                        Lokacija i veličina
                    </Typography>
                    <Typography
                        id="raised-bed-location-title"
                        level="h3"
                        component="h2"
                    >
                        Tvoja gredica raste u Bosiljevu
                    </Typography>
                    <Typography level="body1" secondary className="text-pretty">
                        Gredica se nalazi na partnerskom OPG-u u Bosiljevu u
                        Bjelovarsko-bilogorskoj županiji. Ondje se obavljaju
                        radnje na tvojoj gredici, uključujući pripremu tla,
                        sadnju, održavanje i berbu.
                    </Typography>
                    <Typography level="body1" secondary className="text-pretty">
                        Standardna gredica ima 2 x 1 m i 18 polja za sadnju. U
                        aplikaciji je prikazana kao dva bloka od 1 x 1 m, što
                        olakšava planiranje i pregled.
                    </Typography>
                </div>
                <div className="relative min-h-64 overflow-hidden rounded-xl bg-muted md:min-h-80 dark:bg-accent">
                    <Image
                        src="https://myegtvromcktt2y7.public.blob.vercel-storage.com/raised-beds/raised-beds-field-002-ONlEvebgrNCwJOCZdFI2bEXDgjfShz.jpg"
                        alt="Red podignutih gredica napunjenih tlom na OPG-u"
                        fill
                        sizes="(min-width: 1280px) 600px, (min-width: 768px) 50vw, 100vw"
                        className="object-cover"
                    />
                    <span className="landing-step-actor absolute top-3 left-3">
                        <MapPin aria-hidden />
                        OPG Bosiljevo
                    </span>
                </div>
            </div>
        </section>
    );
}
