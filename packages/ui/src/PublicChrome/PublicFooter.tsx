import { adviceLabel } from '@gredice/js/advice';
import { memo, type SVGProps } from 'react';
import type { SectionData } from '../cms';
import { Footer1, SectionsView } from '../cms';
import {
    CompanyFacebook,
    CompanyGitHub,
    CompanyReddit,
    CompanyX,
} from '../icons';
import { Logotype } from './Logotype';
import {
    type PublicChromeLinkMode,
    PublicPagePaths,
    publicChromeHref,
    publicNavigationLink,
} from './links';
import { PublicEnvironmentFooterControls } from './PublicEnvironmentFooterControls';
import { PublicEnvironmentFooterLandscape } from './PublicEnvironmentFooterLandscape';
import { PublicFooterOrigin } from './PublicFooterOrigin';

const publicFooterComponentRegistry = {
    Footer1: memo(Footer1),
};

export function CompanyInstagram(props: SVGProps<SVGSVGElement>) {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" {...props}>
            <title>Instagram</title>
            <path
                fill="currentColor"
                d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z"
            />
        </svg>
    );
}

export function CompanyWhatsApp(props: SVGProps<SVGSVGElement>) {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" {...props}>
            <title>WhatsApp</title>
            <path
                fill="currentColor"
                d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"
            />
        </svg>
    );
}

function sectionsData(linkMode: PublicChromeLinkMode): SectionData[] {
    return [
        {
            component: 'Footer1',
            tagline: 'Gredice d.o.o',
            description: <PublicFooterOrigin />,
            asset: (
                <Logotype className="h-auto w-[210px] max-w-full" external />
            ),
            features: [
                {
                    tagline: 'FooterUtility',
                    asset: <PublicEnvironmentFooterControls />,
                },
                {
                    header: 'Ponuda',
                    ctas: [
                        {
                            label: 'Podignuta gredica',
                            href: publicChromeHref(
                                PublicPagePaths.RaisedBeds,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Sjetva biljaka',
                            href: publicChromeHref(
                                PublicPagePaths.Sowing,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Cjenik',
                            href: publicChromeHref(
                                PublicPagePaths.Pricing,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Outlet',
                            href: publicChromeHref(
                                PublicPagePaths.Outlet,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Dostava',
                            href: publicChromeHref(
                                PublicPagePaths.Delivery,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Dostava povrća u Zagrebu',
                            href: publicChromeHref(
                                PublicPagePaths.DeliveryZagreb,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Termini dostave',
                            href: publicChromeHref(
                                PublicPagePaths.DeliverySlots,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Povrati i povrat novca',
                            href: publicChromeHref(
                                PublicPagePaths.Refunds,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Kvaliteta i sigurnost uroda',
                            href: publicChromeHref(
                                PublicPagePaths.QualityHarvestSafety,
                                linkMode,
                            ),
                        },
                    ],
                },
                {
                    header: 'Vrtlarski vodič',
                    ctas: [
                        {
                            label: adviceLabel,
                            href: publicChromeHref(
                                PublicPagePaths.Advice,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Vodič za prvu gredicu',
                            href: publicChromeHref(
                                PublicPagePaths.FirstRaisedBedGuide,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Biljke',
                            href: publicChromeHref(
                                PublicPagePaths.Plants,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Kalendar sjetve',
                            href: publicChromeHref(
                                PublicPagePaths.SowingCalendar,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Biljni susjedi',
                            href: publicChromeHref(
                                PublicPagePaths.CompanionPlanting,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Sjeme',
                            href: publicChromeHref(
                                PublicPagePaths.Seeds,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Brendovi sjemena',
                            href: publicChromeHref(
                                PublicPagePaths.SeedBrands,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Bolesti',
                            href: publicChromeHref(
                                PublicPagePaths.PlantDiseases,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Štetnici',
                            href: publicChromeHref(
                                PublicPagePaths.PlantPests,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Radnje',
                            href: publicChromeHref(
                                PublicPagePaths.Operations,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Blokovi',
                            href: publicChromeHref(
                                PublicPagePaths.Blocks,
                                linkMode,
                            ),
                        },
                    ],
                },
                {
                    header: 'Zajednica i nagrade',
                    ctas: [
                        {
                            label: 'Vrtovi',
                            href: publicChromeHref(
                                PublicPagePaths.PublicGardens,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Korisnici',
                            href: publicChromeHref(
                                PublicPagePaths.Users,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Postignuća',
                            href: publicChromeHref(
                                PublicPagePaths.Achievements,
                                linkMode,
                            ),
                        },
                        {
                            label: 'XP i razine',
                            href: publicChromeHref(
                                PublicPagePaths.Experience,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Suncokreti',
                            href: publicChromeHref(
                                PublicPagePaths.Sunflowers,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Preporuke',
                            href: publicChromeHref(
                                PublicPagePaths.Referrals,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Moji prijedlozi',
                            href: publicChromeHref(
                                PublicPagePaths.MySuggestions,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Pozadine',
                            href: publicChromeHref(
                                PublicPagePaths.Wallpapers,
                                linkMode,
                            ),
                        },
                        {
                            label: 'WhatsApp zajednica',
                            href: 'https://gredice.link/wa',
                        },
                        { label: 'Instagram', href: 'https://gredice.link/ig' },
                        { label: 'Facebook', href: 'https://gredice.link/fb' },
                        {
                            label: 'r/gredice',
                            href: 'https://www.reddit.com/r/gredice/',
                        },
                        {
                            label: 'Razgovori na GitHub-u',
                            href: 'https://github.com/gredice/gredice/discussions',
                        },
                    ],
                },
                {
                    header: 'Gredice',
                    ctas: [
                        {
                            label: 'O nama',
                            href: publicChromeHref(
                                PublicPagePaths.AboutUs,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Novosti',
                            ...publicNavigationLink(
                                PublicPagePaths.News,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Što je novo',
                            ...publicNavigationLink(
                                PublicPagePaths.WhatsNew,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Česta pitanja',
                            href: publicChromeHref(
                                PublicPagePaths.FAQ,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Kontaktiraj nas',
                            href: publicChromeHref(
                                PublicPagePaths.Contact,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Politika privatnosti',
                            href: publicChromeHref(
                                PublicPagePaths.LegalPrivacy,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Uvjeti korištenja',
                            href: publicChromeHref(
                                PublicPagePaths.LegalTerms,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Politika kolačića',
                            href: publicChromeHref(
                                PublicPagePaths.LegalCookies,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Natječaji',
                            href: publicChromeHref(
                                PublicPagePaths.LegalOccasions,
                                linkMode,
                            ),
                        },
                        {
                            label: 'API dokumentacija',
                            href: publicChromeHref(
                                PublicPagePaths.PublicApiDocs,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Gredice MCP server',
                            href: publicChromeHref(
                                PublicPagePaths.MCP,
                                linkMode,
                            ),
                        },
                        {
                            label: 'Status sustava',
                            href: PublicPagePaths.Status,
                        },
                        {
                            label: 'Licenca izvornog koda',
                            href: publicChromeHref(
                                PublicPagePaths.LegalLicense,
                                linkMode,
                            ),
                        },
                    ],
                },
            ],
            ctas: [
                {
                    label: 'WhatsApp zajednica',
                    href: 'https://gredice.link/wa',
                    icon: <CompanyWhatsApp />,
                },
                {
                    label: 'Instagram',
                    href: 'https://gredice.link/ig',
                    icon: <CompanyInstagram />,
                },
                {
                    label: 'Facebook',
                    href: 'https://gredice.link/fb',
                    icon: <CompanyFacebook />,
                },
                {
                    label: 'reddit',
                    href: 'https://www.reddit.com/r/gredice/',
                    icon: <CompanyReddit />,
                },
                {
                    label: 'GitHub',
                    href: 'https://github.com/gredice',
                    icon: <CompanyGitHub />,
                },
                {
                    label: 'X',
                    href: 'https://x.com/gredicecom',
                    icon: <CompanyX />,
                },
            ],
        },
    ];
}

export function PublicFooter({
    linkMode = 'relative',
}: {
    linkMode?: PublicChromeLinkMode;
}) {
    return (
        <div className="site-footer">
            <SectionsView
                sectionsData={sectionsData(linkMode)}
                componentsRegistry={publicFooterComponentRegistry}
            />
            <PublicEnvironmentFooterLandscape />
        </div>
    );
}
