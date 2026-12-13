import type { WinterGardenId } from '@gredice/game';

// Times follow the garden's sunrise and sunset, independent of browser timezone.
export const winterScenes = {
    lake: {
        time: 0.77,
        hint: 'Premjesti pingvina ili promijeni oblik jezera i isprobaj klizanje.',
    },
    snow: {
        time: 0.5,
        hint: 'Proširi utvrdu i spoji snježne rubnjake.',
    },
    doorstep: {
        time: 0.9,
        hint: 'Otvori vrata i prođi ledenom stazom uz fenjer.',
    },
    slope: {
        time: 0.5,
        hint: 'Spoji zavoj i padinu pa se popni na liticu.',
    },
    woodland: {
        time: 0.2,
        hint: 'Potraži srnu u zoru, crvendaća danju i sovu noću.',
    },
    market: {
        time: 0.77,
        hint: 'Premjesti poklon i prati soba među štandovima.',
    },
    grove: {
        time: 0.5,
        hint: 'Promijeni datum i usporedi zimsko i ljetno krzno hermelina.',
    },
} satisfies Record<WinterGardenId, { time: number; hint: string }>;
