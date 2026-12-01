export function previewStorageKey(key: string, isLocalHudPreview: boolean) {
    return isLocalHudPreview ? `gredice.debug.profile.preferences.${key}` : key;
}
