const records = {
    page: { name: 'stranica', keep: 'Kopiraj svoj tekst' },
    automation: { name: 'automatizacija', keep: 'Zapiši svoje izmjene' },
} as const;

type RecordKind = keyof typeof records;

function unsavedChangesAdvice(record: RecordKind) {
    return `Tvoja promjena nije spremljena. ${records[record].keep} pa osvježi stranicu.`;
}

/**
 * The record changed first, so nothing was saved over it. It names nobody,
 * because the change can come from another tab of the same admin.
 */
export function saveConflictMessage(
    record: RecordKind,
    hasUnsavedChanges = true,
) {
    return `Ova ${records[record].name} je u međuvremenu promijenjena. ${
        hasUnsavedChanges
            ? unsavedChangesAdvice(record)
            : 'Osvježi stranicu pa pokušaj ponovno.'
    }`;
}

/** An editor opened before versions were compared does not send its version. */
export function outdatedEditorMessage(record: RecordKind) {
    return `Uređivač je u međuvremenu nadograđen. ${unsavedChangesAdvice(record)}`;
}
