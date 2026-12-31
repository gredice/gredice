/**
 * Loads the 3D part of the show. The HUD calls it when the start dialog
 * opens, so a dynamic import keeps Three out of the HUD's own bundle. It
 * rejects when the chunk cannot be loaded, before the only show is spent.
 */
export function preloadNewYearShowScene(): Promise<unknown> {
    return import('./NewYearShowScene');
}
