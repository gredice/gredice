import { MapPin, Sprout } from '@gredice/ui/icons';
import Image from 'next/image';
import PartnerFarmVisual from '../../assets/PartnerFarmVisual.webp';
import { PageHero } from '../../components/shared/PageHero';
import { KnownPages } from '../../src/KnownPages';

export function AboutHero() {
    return (
        <PageHero
            chipIcon={<Sprout aria-hidden />}
            chip="Tvoj vrt, gdje god bio"
            title="O nama"
            description={
                <>
                    Gredice vodi <strong>Gredice d.o.o.</strong> sa sjedištem u
                    Zagrebu. U aplikaciji biraš što će rasti u tvojoj gredici, a
                    partnerski OPG u Bosiljevu obavlja sadnju, njegu i berbu.
                    Pogledaj{' '}
                    <a
                        className="underline underline-offset-4"
                        href={KnownPages.LegalCompany}
                    >
                        službene podatke o tvrtki
                    </a>{' '}
                    ili nam se{' '}
                    <a
                        className="underline underline-offset-4"
                        href={KnownPages.Contact}
                    >
                        javi s pitanjem
                    </a>
                    .
                </>
            }
            secondaryAction={{
                href: `${KnownPages.Landing}#kako-funkcionira`,
                label: 'Kako funkcionira',
            }}
        >
            <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-3xl border border-tertiary/70 bg-brand/10 px-5 pt-14 pb-5 shadow-2xl shadow-foreground/10 sm:px-10 sm:pt-16 sm:pb-8 md:rounded-[2rem]">
                <Image
                    src={PartnerFarmVisual}
                    alt="Ilustracija partnerskog OPG-a s podignutim gredicama"
                    preload
                    sizes="(min-width: 1280px) 700px, (min-width: 1024px) 55vw, 100vw"
                    className="size-full object-contain"
                />
                <span className="landing-step-actor absolute top-4 left-4 sm:top-6 sm:left-6">
                    <MapPin aria-hidden />
                    Partnerski OPG u Bosiljevu
                </span>
            </div>
        </PageHero>
    );
}
