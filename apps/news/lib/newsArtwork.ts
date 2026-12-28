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
    GameGiftIcon,
    GameHarvestIcon,
    GameHealthIcon,
    GameIdeaIcon,
    GameInformationIcon,
    GameJournalIcon,
    GameLeafIcon,
    GameLightningIcon,
    GameMarketStallIcon,
    GamePawIcon,
    GameProfileIcon,
    GameRunIcon,
    GameSeedlingIcon,
    GameSeedPacketIcon,
    GameSettingsIcon,
    GameShovelIcon,
    GameSnowflakeIcon,
    GameSpeakerIcon,
    GameSunflowerIcon,
    GameTagIcon,
    GameTasksIcon,
    GameTrophyIcon,
    GameWaterIcon,
} from '@gredice/ui/GameIcons';
import autumn from '../assets/AutumnGarden.webp';
import delivery from '../assets/DeliveryGarden.webp';
import winter from '../assets/WinterGarden.webp';
import type { NewsListItem } from './news';
import type { ChangelogWeekEntry } from './weeklyChangelog';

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

// Broader tags can accompany the primary topic in a full-size illustration.
const supportingIcons = new Map([
    ['Vrt', GameGardenIcon],
    ['Vrtovi', GameGardenIcon],
    ['Farma', GameShovelIcon],
    ['Korisnici', GameProfileIcon],
    ['Profil', GameProfileIcon],
    ['Novosti', GameJournalIcon],
    ['Gredice', GameSunflowerIcon],
    ['Zvuk', GameSpeakerIcon],
    ['Nagrade', GameGiftIcon],
    ['Savjeti', GameIdeaIcon],
]);

export function changelogIcons(entry: NewsListItem) {
    const icons = new Set([newsTopicIcon(entry)]);
    for (const tag of entry.tags) {
        const icon = topicIcons.get(tag) ?? supportingIcons.get(tag);
        if (icon) icons.add(icon);
    }
    return Array.from(icons);
}

export function newsTopicIcon(entry: NewsListItem | ChangelogWeekEntry) {
    return (
        entry.tags.map((tag) => topicIcons.get(tag)).find(Boolean) ??
        (entry.tags.includes('Vrt')
            ? GameGardenIcon
            : 'category' in entry
              ? GameJournalIcon
              : GameCalendarIcon)
    );
}

export function newsIllustration(slug: string, filename: string) {
    return slug === 'koliko-kosta-dostava-povrca-u-zagrebu' &&
        filename.startsWith('plant-closeup-001-')
        ? delivery
        : illustratedCovers.get(filename);
}
