import { notSproutedRefundPolicy } from '@gredice/js/plants';
import { plantingPriceFaq } from '@gredice/js/pricing';
import { cache } from 'react';
import { getDirectoryEntitiesData } from '../server/getDirectoryEntitiesData';

export const getFaqData = cache(async () => {
    const entries = await getDirectoryEntitiesData('faq');
    return entries?.map((entry) => {
        const { name } = entry.information;
        if (name !== 'request-refund' && name !== 'sowing-price-unit')
            return entry;
        const content =
            name === 'sowing-price-unit'
                ? plantingPriceFaq
                : `${notSproutedRefundPolicy}\n\nZa ostale zahtjeve za povrat javi se podršci i navedi narudžbu ili radnju. Reklamacije za biljke i radnje moguće su unutar 30 dana od kupnje. [Pravila povrata](/povrati-i-povrat-novca).`;
        return { ...entry, information: { ...entry.information, content } };
    });
});
