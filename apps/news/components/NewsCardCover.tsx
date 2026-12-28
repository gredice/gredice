import { cmsImageObjectPosition } from '@gredice/ui/cms';
import {
    GameCalendarIcon,
    GameCameraIcon,
    GameCommunityIcon,
    GameDeliveryIcon,
    GameGardenIcon,
    GameHarvestIcon,
    GameJournalIcon,
    GameLeafIcon,
    GamePawIcon,
    GameSeedlingIcon,
    GameSnowflakeIcon,
    GameSunflowerIcon,
    GameTrophyIcon,
    GameWaterIcon,
} from '@gredice/ui/GameIcons';
import Image from 'next/image';
import autumn from '../assets/AutumnGarden.webp';
import delivery from '../assets/DeliveryGarden.webp';
import winter from '../assets/WinterGarden.webp';
import type { NewsListItem } from '../lib/news';
import type { ChangelogWeekEntry } from '../lib/weeklyChangelog';

// Match the original covers so a new CMS photo takes precedence.
const illustratedCovers = new Map([
    ['zimska-kolekcija-editorial.png', winter],
    ['25-novih-ukrasa-za-jesenski-vrt-editorial.png', autumn],
]);

const topicIcons = new Map([
    ['Biljke', GameLeafIcon],
    ['Sadnja', GameSeedlingIcon],
    ['Njega', GameWaterIcon],
    ['Berba', GameHarvestIcon],
    ['Fotografije', GameCameraIcon],
    ['Dostava', GameDeliveryIcon],
    ['Zajednica', GameCommunityIcon],
    ['Postignuća', GameTrophyIcon],
    ['Suncokreti', GameSunflowerIcon],
    ['Životinje', GamePawIcon],
    ['Zima', GameSnowflakeIcon],
    ['Jesen', GameLeafIcon],
]);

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
    const illustration =
        entry.slug === 'koliko-kosta-dostava-povrca-u-zagrebu' &&
        filename.startsWith('plant-closeup-001-')
            ? delivery
            : illustratedCovers.get(filename);

    // Share images contain the headline and a screenshot, illegible as a thumbnail.
    if (
        !cover ||
        ((compact || weekly) &&
            !illustration &&
            filename.endsWith('-editorial.png'))
    ) {
        const Icon =
            entry.tags.map((tag) => topicIcons.get(tag)).find(Boolean) ??
            (entry.tags.includes('Vrt')
                ? GameGardenIcon
                : 'category' in entry
                  ? GameJournalIcon
                  : GameCalendarIcon);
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
