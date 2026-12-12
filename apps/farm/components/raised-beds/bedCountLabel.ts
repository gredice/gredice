const pluralRules = new Intl.PluralRules('hr');

export function bedCountLabel(
    count: number,
    forms: { one: string; few: string; other: string },
) {
    const category = pluralRules.select(count);
    return `${count} ${forms[category === 'one' || category === 'few' ? category : 'other']}`;
}
