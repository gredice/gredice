'use client';

import type { ReactNode } from 'react';
import { Button } from '../Button';
import { PageNav } from '../Nav';
import { Logotype } from './Logotype';
import {
    type PublicChromeLinkMode,
    PublicPagePaths,
    publicChromeHref,
    publicNavigationLink,
} from './links';
import { NavSearch } from './NavSearch';
import { NavUserButton } from './NavUserButton';

function NavLinkButton({
    href,
    children,
    className,
    linkMode,
}: Readonly<{
    href: string;
    children: ReactNode;
    className?: string;
    linkMode: PublicChromeLinkMode;
}>) {
    return (
        <Button
            {...publicNavigationLink(href, linkMode)}
            // Returning from News mounts a fresh WWW document. Avoid starting
            // speculative Flight streams for every visible WWW destination.
            prefetch={linkMode === 'relative' ? false : undefined}
            variant="plain"
            size="sm"
            className={[
                'h-10 w-full shrink-0 justify-start whitespace-nowrap px-4 text-sm md:h-9 md:w-auto md:justify-center md:px-1.5 lg:px-2.5',
                className,
            ]
                .filter(Boolean)
                .join(' ')}
        >
            {children}
        </Button>
    );
}

export function PublicHeader({
    linkMode = 'relative',
    apiBasePath = '/api/gredice',
}: {
    linkMode?: PublicChromeLinkMode;
    apiBasePath?: string;
}) {
    return (
        <div className="z-20">
            <PageNav
                logo={
                    <Logotype
                        className="h-[38px] w-[128px] sm:w-[140px] md:max-lg:w-[112px]"
                        aria-label="Gredice"
                        external
                    />
                }
                logoHref={publicChromeHref(PublicPagePaths.Landing, linkMode)}
                logoNavigation={
                    linkMode === 'www-origin' ? 'document' : 'client'
                }
                links={[
                    <NavLinkButton
                        key="raised-beds"
                        href={PublicPagePaths.RaisedBeds}
                        linkMode={linkMode}
                    >
                        Gredica
                    </NavLinkButton>,
                    <NavLinkButton
                        key="plants"
                        href={PublicPagePaths.Plants}
                        linkMode={linkMode}
                    >
                        Biljke
                    </NavLinkButton>,
                    <NavLinkButton
                        key="advice"
                        href={PublicPagePaths.Advice}
                        linkMode={linkMode}
                    >
                        <span>
                            Savjeti
                            <span className="md:max-lg:sr-only">
                                {' '}
                                i planovi sadnje
                            </span>
                        </span>
                    </NavLinkButton>,
                    <NavLinkButton
                        key="pricing"
                        href={PublicPagePaths.Pricing}
                        linkMode={linkMode}
                    >
                        Cjenik
                    </NavLinkButton>,
                    <NavLinkButton
                        key="news"
                        href={PublicPagePaths.News}
                        linkMode={linkMode}
                    >
                        Novosti
                    </NavLinkButton>,
                    <NavLinkButton
                        key="faq"
                        href={PublicPagePaths.FAQ}
                        linkMode={linkMode}
                    >
                        Česta pitanja
                    </NavLinkButton>,
                ]}
            >
                <div className="flex shrink-0 items-center gap-1 sm:gap-2">
                    <NavSearch
                        // Keep the search between the logo and the navigation, including the wider 2xl input.
                        className="shrink-0 md:-ml-1 xl:absolute xl:left-[30%] xl:top-1/2 xl:ml-0 xl:-translate-x-1/2 xl:-translate-y-1/2"
                        linkMode={linkMode}
                        apiBasePath={apiBasePath}
                    />
                    <NavUserButton
                        href={PublicPagePaths.GardenApp}
                        apiBasePath={apiBasePath}
                        linkMode={linkMode}
                    />
                </div>
            </PageNav>
        </div>
    );
}
