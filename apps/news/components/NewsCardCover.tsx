import { cmsImageObjectPosition } from '@gredice/ui/cms';
import Image from 'next/image';
import type { NewsListItem } from '../lib/news';
import { newsIllustration, newsTopicIcon } from '../lib/newsArtwork';
import type { ChangelogWeekEntry } from '../lib/weeklyChangelog';

export function NewsCardCover({
    entry,
    compact,
    eager,
    weekly = false,
}: {
    entry: NewsListItem | ChangelogWeekEntry;
    compact: boolean;
    eager: boolean;
    weekly?: boolean;
}) {
    const cover = entry.metaImageUrl;
    const filename = cover?.split(/[?#]/u)[0].split('/').at(-1) ?? '';
    const illustration = newsIllustration(entry.slug, filename);

    // Older weekly covers mix screenshots and headlines that don't fit a square.
    // Keep dedicated artwork at any size and full CMS covers on featured cards.
    const useTopicIcon =
        (weekly && compact) ||
        ((compact || weekly) && filename.endsWith('-editorial.png'));
    if (!cover || (!illustration && useTopicIcon)) {
        const Icon = newsTopicIcon(entry);
        return <Icon aria-hidden className={compact ? 'size-16' : 'size-28'} />;
    }

    return (
        <Image
            fill
            alt=""
            className="object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.035]"
            loading={eager ? 'eager' : 'lazy'}
            sizes={
                compact
                    ? '(min-width: 640px) 128px, 80px'
                    : weekly
                      ? '(min-width: 1280px) 612px, (min-width: 768px) 50vw, 100vw'
                      : '(min-width: 1280px) 400px, (min-width: 768px) 32vw, 100vw'
            }
            src={illustration ?? cover}
            unoptimized={
                !!illustration ||
                !/^https:\/\/[\w-]+\.public\.blob\.vercel-storage\.com\//u.test(
                    cover,
                )
            }
            style={{
                objectPosition: illustration
                    ? 'center'
                    : cmsImageObjectPosition(
                          entry.metaImagePoiX,
                          entry.metaImagePoiY,
                      ),
            }}
        />
    );
}
