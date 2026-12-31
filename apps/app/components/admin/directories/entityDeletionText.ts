import { croatianPlural } from '@gredice/js/i18n';

function linkedRecordsText(linkedRecords: number | null | undefined) {
    if (linkedRecords === undefined) {
        return 'Provjeravamo koji zapisi upućuju na njega…';
    }
    if (linkedRecords === null) {
        return 'Nije bilo moguće provjeriti upućuju li drugi zapisi na njega.';
    }
    if (linkedRecords === 0) {
        return 'Nijedan drugi zapis ne upućuje na njega.';
    }

    return croatianPlural(linkedRecords, {
        one: `Na njega upućuje ${linkedRecords} zapis, koji će izgubiti tu vezu.`,
        few: `Na njega upućuju ${linkedRecords} zapisa, koji će izgubiti tu vezu.`,
        many: `Na njega upućuje ${linkedRecords} zapisa, koji će izgubiti tu vezu.`,
    });
}

/**
 * What an admin loses by deleting a record. The number of records that link to
 * it is `undefined` while it loads and `null` when it could not be loaded.
 */
export function entityDeletionText(linkedRecords: number | null | undefined) {
    return `Zapis i svi njegovi podaci nestat će iz direktorija i s javnih stranica. ${linkedRecordsText(linkedRecords)} To se ne može poništiti.`;
}
