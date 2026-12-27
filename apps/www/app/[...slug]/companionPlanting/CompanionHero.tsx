import type { SectionData } from '@gredice/ui/cms';
import { GameHeartIcon } from '@gredice/ui/GameIcons';
import { Sprout } from '@gredice/ui/icons';
import { PageHeaderSection } from '@gredice/ui/PageHeader';
import Image from 'next/image';
import illustration from '../../../assets/CompanionPlanting.webp';
import { PageHero } from '../../../components/shared/PageHero';
import { KnownPages } from '../../../src/KnownPages';

export function CompanionHero(section: SectionData) {
    if (section.assetUrl || section.asset) {
        return <PageHeaderSection {...section} />;
    }

    return (
        <PageHero
            chipIcon={<Sprout aria-hidden />}
            chip="Što saditi zajedno?"
            title={section.header}
            description={section.description}
            secondaryAction={{
                href: KnownPages.Plants,
                label: 'Sve biljke',
            }}
        >
            <figure className="relative m-0 justify-self-center">
                <Image
                    src={illustration}
                    alt="Rajčica i bosiljak rastu zajedno u podignutoj gredici"
                    preload
                    sizes="(min-width: 1024px) 448px, (min-width: 640px) 352px, 256px"
                    className="size-64 object-contain sm:size-[22rem] lg:size-[28rem]"
                />
                <figcaption className="relative mx-auto -mt-7 flex w-fit items-center gap-2 rounded-full border border-tertiary border-b-4 bg-card px-5 py-2 font-medium shadow-sm sm:-mt-10">
                    Rajčica
                    <GameHeartIcon aria-hidden className="size-7" />
                    Bosiljak
                </figcaption>
            </figure>
        </PageHero>
    );
}
