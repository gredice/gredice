import { useEffect, useRef } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { GardenThemeProvider } from '../components/providers/GardenThemeProvider';

export function GardenThemeHydrationStory({ markup }: { markup: string }) {
    const container = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!container.current) {
            return;
        }

        const root = hydrateRoot(
            container.current,
            <GardenThemeProvider>
                <span
                    ref={(element) => {
                        if (element) {
                            element.dataset.hydrated = 'true';
                        }
                    }}
                >
                    Garden content
                </span>
            </GardenThemeProvider>,
        );

        return () => queueMicrotask(() => root.unmount());
    }, []);

    return (
        <div
            ref={container}
            // biome-ignore lint/security/noDangerouslySetInnerHtml: The fixture hydrates markup rendered by React in the test.
            dangerouslySetInnerHTML={{ __html: markup }}
        />
    );
}
