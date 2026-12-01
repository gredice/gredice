export function isAdventEpicPreviewEnabled(
    target: string | undefined,
    configured: string | undefined,
) {
    return target === 'preview' && configured === 'true';
}
