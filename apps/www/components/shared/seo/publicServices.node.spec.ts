import assert from 'node:assert/strict';
import test from 'node:test';
import { maximumDeliveryDistanceKilometres } from '@gredice/js/delivery';
import { merchantReturnPolicy } from '../../../src/merchantReturnPolicy';
import { publicCompanyDetails } from '../../../src/publicCompanyDetails';
import { organizationId, serviceData, websiteData } from './publicServices';
import {
    serializeValidStructuredData,
    validateStructuredData,
} from './structuredDataValidation';

test('one company publishes the site and provides each canonical service', () => {
    assert.equal(organizationId, 'https://www.gredice.com/#organization');
    assert.equal(websiteData['@id'], 'https://www.gredice.com/#website');
    assert.equal(websiteData.publisher['@id'], organizationId);
    assert.deepEqual(validateStructuredData(websiteData), []);
    for (const key of ['garden', 'delivery', 'sowing', 'zagreb'] as const) {
        const service = serviceData(key);
        assert.equal(service.provider['@id'], organizationId);
        assert.equal(service.provider.name, publicCompanyDetails.name);
        assert.equal(service['@id'], `${service.url}#service`);
        assert.equal(new URL(service.url).origin, websiteData.url.slice(0, -1));
        assert.deepEqual(validateStructuredData(service), []);
        assert.equal('address' in service, false);
    }
    assert.equal('areaServed' in serviceData('garden'), false);
    assert.deepEqual(serviceData('zagreb').areaServed, {
        '@type': 'City',
        name: 'Zagreb',
    });
    assert.match(
        String(serviceData('delivery').areaServed),
        new RegExp(`${maximumDeliveryDistanceKilometres} km cestom`),
    );
});

test('rejects broken references, unnamed services and nonpublic URLs', () => {
    for (const data of [
        { ...websiteData, publisher: {} },
        { ...websiteData, '@id': '#site' },
        { ...serviceData('sowing'), name: '' },
        { ...serviceData('delivery'), url: 'javascript:void(0)' },
        { ...serviceData('garden'), provider: { name: 'Gredice' } },
    ]) {
        assert.equal(serializeValidStructuredData(data).serializedData, null);
    }
    assert.equal('returnMethod' in merchantReturnPolicy, false);
    assert.equal(merchantReturnPolicy.merchantReturnDays, 30);
});
