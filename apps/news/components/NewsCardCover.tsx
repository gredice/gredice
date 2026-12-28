import { cmsImageObjectPosition } from '@gredice/ui/cms';
import {
    GameBackpackIcon,
    GameBasketIcon,
    GameBellIcon,
    GameBlocksIcon,
    GameCalendarIcon,
    GameCameraIcon,
    GameCloudIcon,
    GameCommunityIcon,
    GameDeliveryIcon,
    GameGardenIcon,
    GameGardenPlanIcon,
    GameHarvestIcon,
    GameHealthIcon,
    GameInformationIcon,
    GameJournalIcon,
    GameLeafIcon,
    GameLightningIcon,
    GameMarketStallIcon,
    GamePawIcon,
    GameRunIcon,
    GameSeedlingIcon,
    GameSeedPacketIcon,
    GameSettingsIcon,
    GameSnowflakeIcon,
    GameSunflowerIcon,
    GameTagIcon,
    GameTasksIcon,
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
    ['Njega biljaka', GameHealthIcon],
    ['Zalijevanje', GameWaterIcon],
    ['Sjetva', GameSeedPacketIcon],
    ['Staklenik', GameSeedlingIcon],
    ['Berba', GameHarvestIcon],
    ['Fotografije', GameCameraIcon],
    ['Dostava', GameDeliveryIcon],
    ['Zajednica', GameCommunityIcon],
    ['Postignuća', GameTrophyIcon],
    ['Suncokreti', GameSunflowerIcon],
    ['Suncokret', GameSunflowerIcon],
    ['Životinje', GamePawIcon],
    ['Ljubimci', GamePawIcon],
    ['Zima', GameSnowflakeIcon],
    ['Jesen', GameLeafIcon],
    ['Vrijeme', GameCloudIcon],
    ['Uređenje', GameGardenPlanIcon],
    ['Uređivanje', GameGardenPlanIcon],
    ['Dekoracije', GameBlocksIcon],
    ['Šetnja', GameRunIcon],
    ['Inventar', GameBackpackIcon],
    ['Košarica', GameBasketIcon],
    ['Kupnja', GameBasketIcon],
    ['Outlet', GameMarketStallIcon],
    ['Cjenik', GameTagIcon],
    ['Radnje', GameTasksIcon],
    ['Raspored', GameCalendarIcon],
    ['Status', GameInformationIcon],
    ['Obavijesti', GameBellIcon],
    ['Postavke', GameSettingsIcon],
    ['Performanse', GameLightningIcon],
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

    // Older weekly covers mix screenshots and headlines that don't fit a square.
    // Keep dedicated artwork at any size and full CMS covers on featured cards.
    const useTopicIcon =
        (weekly && compact) ||
        ((compact || weekly) && filename.endsWith('-editorial.png'));
    if (!cover || (!illustration && useTopicIcon)) {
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
