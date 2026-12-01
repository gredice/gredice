'use client';

import { gameCardClassName } from '@gredice/game/game-pieces';
import { ArrowUpRight } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Logotype } from '../Logotype';
import styles from './LoginModal.module.css';

/** The space kept free between the banner and the sign-in card. */
const bannerGapPx = 12;
const bannerStripProperty = '--login-banner-strip';

/**
 * The link to gredice.com above the sign-in card, as a small cream game
 * card. It is portalled to the body: the app root is its own stacking
 * context, so from inside it the banner would sit under the modal's
 * backdrop. It publishes the strip it takes at the top of the screen as
 * `--login-banner-strip`, and the sign-in card stays below that strip.
 */
export default function LoginBanner() {
    const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
    const stripRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        setPortalTarget(document.body);
    }, []);

    useEffect(() => {
        const strip = stripRef.current;
        if (!portalTarget || !strip) {
            return;
        }

        const root = document.documentElement;
        function publishStrip() {
            if (!strip) {
                return;
            }
            const { bottom } = strip.getBoundingClientRect();
            root.style.setProperty(
                bannerStripProperty,
                `${Math.ceil(bottom + bannerGapPx).toString()}px`,
            );
        }

        publishStrip();
        const observer = new ResizeObserver(publishStrip);
        observer.observe(strip);
        window.addEventListener('resize', publishStrip);
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', publishStrip);
            root.style.removeProperty(bannerStripProperty);
        };
    }, [portalTarget]);

    if (!portalTarget) {
        return null;
    }

    return createPortal(
        <div
            ref={stripRef}
            className="pointer-events-none fixed top-0 right-[var(--game-safe-area-right,0px)] left-[var(--game-safe-area-left,0px)] z-[51] flex justify-center px-4 pt-[calc(var(--game-safe-area-top,0px)+0.75rem)] sm:px-6 md:pt-[calc(var(--game-safe-area-top,0px)+1rem)]"
            data-login-banner=""
        >
            <Link
                href="https://www.gredice.com"
                className={cx(
                    gameCardClassName,
                    styles.banner,
                    'pointer-events-auto grid max-w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3.5 pt-2 pb-2.5 sm:flex sm:gap-4 sm:px-4',
                )}
                target="_blank"
                rel="noreferrer"
            >
                <Logotype className="h-6 w-auto shrink-0 justify-self-start dark:fill-[#68ba7f] sm:h-7" />
                <span className="col-span-2 row-start-2 text-left text-xs leading-snug font-bold text-foreground sm:text-sm">
                    Znaš li već za Gredice ili želiš saznati više?
                </span>
                <span className={styles.bannerAction}>
                    Posjeti gredice.com
                    <ArrowUpRight
                        aria-hidden
                        className="size-3.5 shrink-0"
                        strokeWidth={3}
                    />
                </span>
            </Link>
        </div>,
        portalTarget,
    );
}
