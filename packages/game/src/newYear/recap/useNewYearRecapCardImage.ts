import { type RefObject, useEffect, useState } from 'react';
import logotype from '../../../../../assets/brand/gredice-logotype.svg';
import hero from './assets/new-year-hero.webp';
import { createNewYearRecapCardImage } from './newYearRecapCardImage';
import type {
    NewYearRecapCard,
    NewYearRecapCardFact,
} from './newYearRecapContent';

export type NewYearRecapCardImage =
    | { status: 'pending' }
    | { status: 'ready'; file: File; url: string }
    | { status: 'failed' };

export const newYearRecapFilename = 'gredice-2026.png';

/** After this the text alone can be shared, and the picture still may come. */
const patienceMs = 12_000;

// Next.js static imports carry metadata; Vite's imports are asset URLs.
function assetUrl(asset: string | { src: string }) {
    return typeof asset === 'string' ? asset : asset.src;
}

function readFontFamily(element: HTMLElement) {
    const style = getComputedStyle(element);
    const montserrat = style.getPropertyValue('--font-montserrat').trim();
    const [family] = (montserrat || style.fontFamily).split(',', 1);
    return `${family || 'Montserrat'}, sans-serif`;
}

/** The files behind the game icons drawn inside `source`. */
function readIconUrls(card: NewYearRecapCard, source: HTMLElement) {
    const urls = new Map<NewYearRecapCardFact['id'], string>();
    for (const { id } of card.facts) {
        const href = source
            .querySelector(`[data-recap-icon="${id}"] image`)
            ?.getAttribute('href');
        if (href) urls.set(id, href);
    }
    return urls;
}

/**
 * Draws the shared picture as soon as the recap is known. A share sheet opens
 * only straight from a press, so the picture cannot be made there.
 */
export function useNewYearRecapCardImage(
    card: NewYearRecapCard | null,
    sourceRef: RefObject<HTMLElement | null>,
) {
    const [image, setImage] = useState<NewYearRecapCardImage>({
        status: 'pending',
    });

    useEffect(() => {
        const source = sourceRef.current;
        if (!card || !source) return;
        let url: string | null = null;
        let cancelled = false;
        setImage({ status: 'pending' });
        const patience = window.setTimeout(
            () => setImage({ status: 'failed' }),
            patienceMs,
        );
        createNewYearRecapCardImage({
            card,
            fontFamily: readFontFamily(source),
            heroUrl: assetUrl(hero),
            iconUrls: readIconUrls(card, source),
            logotypeUrl: assetUrl(logotype),
        })
            .then((blob) => {
                if (cancelled) return;
                url = URL.createObjectURL(blob);
                setImage({
                    status: 'ready',
                    file: new File([blob], newYearRecapFilename, {
                        type: 'image/png',
                    }),
                    url,
                });
            })
            .catch(() => {
                if (!cancelled) setImage({ status: 'failed' });
            })
            .finally(() => window.clearTimeout(patience));
        return () => {
            cancelled = true;
            window.clearTimeout(patience);
            if (url) URL.revokeObjectURL(url);
        };
    }, [card, sourceRef]);

    return image;
}
