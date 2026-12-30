const collator = new Intl.Collator('hr');

export function compareCatalogueLabels(
    left: { information: { label: string } },
    right: { information: { label: string } },
) {
    return collator.compare(left.information.label, right.information.label);
}
