import { KnownPages } from '../../../src/KnownPages';
import { PublicBreadcrumbs } from './PublicBreadcrumbs';
import { serviceData } from './publicServices';
import { StructuredDataScript } from './StructuredDataScript';

export function ServicePageHeader({
    label,
    service,
}: {
    label: string;
    service: Parameters<typeof serviceData>[0];
}) {
    return (
        <>
            <PublicBreadcrumbs
                items={[
                    { label: 'Naslovnica', href: KnownPages.Landing },
                    ...(service === 'zagreb'
                        ? [{ label: 'Dostava', href: KnownPages.Delivery }]
                        : []),
                    { label },
                ]}
            />
            <StructuredDataScript data={serviceData(service)} />
        </>
    );
}
