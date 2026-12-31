import { croatianPlural } from '@gredice/js/i18n';

/**
 * What an admin loses by deleting an attribute. The values already filled in
 * stay stored and public, only the admin no longer shows them.
 */
export function attributeDeletionText(
    entityTypeLabel: string,
    filledRecords: number,
) {
    const records = croatianPlural(filledRecords, {
        one: 'zapisu',
        few: 'zapisa',
        many: 'zapisa',
    });
    const loss =
        filledRecords > 0
            ? `Atribut i njegove vrijednosti nestat će iz zapisa tipa „${entityTypeLabel}” u administraciji. Popunjen je u ${filledRecords} ${records}, a javne stranice i dalje ga mogu prikazivati.`
            : `Atribut će nestati iz svih zapisa tipa „${entityTypeLabel}”. Nijedan zapis ga nema popunjenog.`;

    return `${loss} To se ne može poništiti.`;
}
