import { resolveGameDayNightTheme } from './dayNightTheme';

type GameThemeState = Parameters<typeof resolveGameDayNightTheme>[0];
type GameTheme = ReturnType<typeof resolveGameDayNightTheme>;
export type GameThemeOwner = 'foreground' | 'viewer';

export function createGameThemeSource() {
    const scenes = new Set<{ owner: GameThemeOwner; theme: GameTheme }>();
    const listeners = new Set<() => void>();
    let publishedTheme: GameTheme | undefined;
    let updateQueued = false;

    function getTheme() {
        // Keep the current owner among peers. A foreground garden takes
        // precedence over viewers that might be embedded alongside it.
        let viewerTheme: GameTheme | undefined;
        for (const scene of scenes) {
            if (scene.owner === 'foreground') {
                return scene.theme;
            }
            viewerTheme ??= scene.theme;
        }
        return viewerTheme;
    }

    function publishThemeChange() {
        if (updateQueued || getTheme() === publishedTheme) {
            return;
        }

        // Coalesce scene handoffs and Strict Mode effect cleanup/setup.
        updateQueued = true;
        queueMicrotask(() => {
            updateQueued = false;
            const theme = getTheme();
            if (theme !== publishedTheme) {
                publishedTheme = theme;
                for (const listener of listeners) {
                    listener();
                }
            }
        });
    }

    return {
        getTheme,
        register(
            owner: GameThemeOwner,
            store: {
                getState: () => GameThemeState;
                subscribe: (
                    listener: (
                        state: GameThemeState,
                        previous: GameThemeState,
                    ) => void,
                ) => () => void;
            },
        ) {
            const scene: { owner: GameThemeOwner; theme: GameTheme } = {
                owner,
                theme: resolveGameDayNightTheme(store.getState()),
            };
            scenes.add(scene);
            const unsubscribe = store.subscribe((state, previous) => {
                if (
                    state.timeOfDay !== previous.timeOfDay ||
                    state.dayNightCycleDisabled !==
                        previous.dayNightCycleDisabled
                ) {
                    scene.theme = resolveGameDayNightTheme(state);
                    publishThemeChange();
                }
            });
            publishThemeChange();

            return () => {
                unsubscribe();
                scenes.delete(scene);
                publishThemeChange();
            };
        },
        subscribe(listener: () => void) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
}

export const gameThemeSource = createGameThemeSource();
