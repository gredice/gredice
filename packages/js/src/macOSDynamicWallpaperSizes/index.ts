export const macOSDynamicWallpaperSizeKeys = [
    'fullHd',
    'uhd',
    'fiveK',
    'ultrawide',
] as const;

export type MacOSDynamicWallpaperSize =
    (typeof macOSDynamicWallpaperSizeKeys)[number];

export const macOSDynamicWallpaperSizes = {
    fullHd: { height: 1080, width: 1920 },
    uhd: { height: 2160, width: 3840 },
    fiveK: { height: 2880, width: 5120 },
    ultrawide: { height: 1440, width: 3440 },
} satisfies Record<
    MacOSDynamicWallpaperSize,
    { height: number; width: number }
>;
