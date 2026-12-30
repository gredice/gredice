import { useEffect, useRef } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { OutletOfferFormFields } from '../app/admin/outlet/OutletOfferFormFields';
import { outletFieldsProps } from './outletFieldsProps';

/** Takes over markup that was rendered on a server in another time zone. */
export function OutletFieldsHydrationHarness({ markup }: { markup: string }) {
    const container = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!container.current) return;

        const root = hydrateRoot(
            container.current,
            <OutletOfferFormFields {...outletFieldsProps} />,
            {
                onRecoverableError(error) {
                    document.documentElement.dataset.hydrationError =
                        String(error);
                },
            },
        );
        return () => queueMicrotask(() => root.unmount());
    }, []);

    return (
        <div
            ref={container}
            // biome-ignore lint/security/noDangerouslySetInnerHtml: The harness hydrates markup rendered by React in the test.
            dangerouslySetInnerHTML={{ __html: markup }}
        />
    );
}
