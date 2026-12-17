import {
    getPublishedSunflowerPackages,
    publicCatalogTables,
    publicReadCached,
    type SunflowerPackage,
} from '@gredice/storage';
import { cache } from 'react';

export type PublicSunflowerPackage = Pick<
    SunflowerPackage,
    | 'entityId'
    | 'code'
    | 'name'
    | 'tag'
    | 'descriptionShort'
    | 'descriptionLong'
    | 'cta'
    | 'displayOrder'
    | 'priceCents'
    | 'priceEur'
    | 'currency'
    | 'sunflowers'
    | 'baseSunflowers'
    | 'bonusSunflowers'
    | 'bonusPercentage'
    | 'role'
    | 'isActive'
    | 'isOneTime'
    | 'upsellTriggerCode'
    | 'showInPrimaryList'
>;

function toPublicSunflowerPackage({
    entityId,
    code,
    name,
    tag,
    descriptionShort,
    descriptionLong,
    cta,
    displayOrder,
    priceCents,
    priceEur,
    currency,
    sunflowers,
    baseSunflowers,
    bonusSunflowers,
    bonusPercentage,
    role,
    isActive,
    isOneTime,
    upsellTriggerCode,
    showInPrimaryList,
}: PublicSunflowerPackage): PublicSunflowerPackage {
    return {
        entityId,
        code,
        name,
        tag,
        descriptionShort,
        descriptionLong,
        cta,
        displayOrder,
        priceCents,
        priceEur,
        currency,
        sunflowers,
        baseSunflowers,
        bonusSunflowers,
        bonusPercentage,
        role,
        isActive,
        isOneTime,
        upsellTriggerCode,
        showInPrimaryList,
    };
}

async function readPublicPackages() {
    return (await getPublishedSunflowerPackages()).map(
        toPublicSunflowerPackage,
    );
}

export const getPublicSunflowerPackages = cache(async () => {
    // Stripe identifiers and eligibility stay outside the shared projection.
    let live: PublicSunflowerPackage[] | undefined;
    const packages = await publicReadCached(
        'cjenik:active-packages:v1',
        async () => {
            live = await readPublicPackages();
            return live.length <= 128 ? live : null;
        },
        publicCatalogTables,
    );
    if (live) return live;
    if (
        !Array.isArray(packages) ||
        packages.length > 128 ||
        !packages.every(
            (pkg) =>
                pkg?.isActive === true &&
                Number.isInteger(pkg.entityId) &&
                Number.isFinite(pkg.priceEur),
        )
    ) {
        return readPublicPackages();
    }
    return packages.map(toPublicSunflowerPackage);
});
