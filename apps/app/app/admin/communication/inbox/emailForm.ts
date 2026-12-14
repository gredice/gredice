// Leave room for the rest of the multipart action under Vercel's default
// 4.5 MB request limit. ACS also counts base64 overhead toward its 10 MB limit.
export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;
export const MAX_RECIPIENTS = 50;
export const MAX_SUBJECT_LENGTH = 255;
export const MAX_MESSAGE_BYTES = 128 * 1024;

export const recipientLabels = { to: 'Za', cc: 'Cc', bcc: 'Bcc' };
type RecipientField = keyof typeof recipientLabels;
export type EmailFields = Record<
    RecipientField | 'subject' | 'message',
    string
>;

export function parseRecipients(value: string) {
    return value
        .split(/[,;\r\n]/)
        .map((address) => address.trim())
        .filter(Boolean);
}

export function isEmailAddress(value: string) {
    if (value.length > 254) return false;
    const [local, domain, extra] = value.split('@');
    if (!local || !domain || extra !== undefined || local.length > 64)
        return false;
    return (
        local
            .split('.')
            .every((part) => /^[\w!#$%&'*+/=?^`{|}~-]+$/.test(part)) &&
        domain.includes('.') &&
        domain
            .split('.')
            .every((part) =>
                /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part),
            )
    );
}

export function validateEmailForm(
    fields: EmailFields,
): { field: keyof EmailFields; error: string } | undefined {
    const seen = new Set<string>();
    for (const field of ['to', 'cc', 'bcc'] as const) {
        const label = recipientLabels[field];
        // Enough space for 50 maximum-length addresses and delimiters.
        if (fields[field].length > 16 * 1024)
            return { field, error: `Skratite popis adresa u polju ${label}.` };
        const addresses = parseRecipients(fields[field]);
        if (field === 'to' && !addresses.length)
            return { field, error: 'Unesite barem jednu adresu u polje Za.' };
        for (const address of addresses) {
            if (!isEmailAddress(address))
                return {
                    field,
                    error: `Provjerite email adresu u polju ${label}.`,
                };
            const key = address.toLowerCase();
            if (seen.has(key))
                return {
                    field,
                    error: `Uklonite ponovljenu adresu iz polja ${label}.`,
                };
            seen.add(key);
            if (seen.size > MAX_RECIPIENTS)
                return {
                    field,
                    error: `Poruku možete poslati na najviše ${MAX_RECIPIENTS} adresa.`,
                };
        }
    }

    if (!fields.subject.trim())
        return { field: 'subject', error: 'Unesite naslov poruke.' };
    if (
        fields.subject.length > MAX_SUBJECT_LENGTH ||
        /\p{Cc}/u.test(fields.subject)
    )
        return {
            field: 'subject',
            error: 'Naslov mora biti u jednom retku i imati najviše 255 znakova.',
        };
    if (!fields.message.trim() || fields.message.includes('\0'))
        return { field: 'message', error: 'Unesite tekst poruke.' };
    if (new TextEncoder().encode(fields.message).length > MAX_MESSAGE_BYTES)
        return {
            field: 'message',
            error: 'Skratite tekst poruke na najviše 128 KB.',
        };
}

export function validateAttachments(files: File[]): string | undefined {
    if (!Array.isArray(files)) return 'Ponovno odaberite priloge.';
    let total = 0;
    for (const file of files) {
        if (
            !(file instanceof File) ||
            !file.name.trim() ||
            /[/\\\p{Cc}]/u.test(file.name) ||
            !file.size
        )
            return 'Uklonite prazan ili neispravan prilog.';
        if (!/^[\w.+-]+\/[\w.+-]+$/.test(file.type))
            return `Nepoznata vrsta priloga „${file.name}”. Odaberite drugu datoteku.`;
        total += file.size;
        if (total > MAX_ATTACHMENT_BYTES)
            return 'Ukupna veličina priloga ne smije premašiti 4 MB.';
    }
}

// Quotes are plain text from the log, never source HTML or recipient headers.
export function composeMessage(body: string, sender: string, original: string) {
    const quote = original
        .replace(/[\\`*_{}[\]()#+.!<>~|-]/g, '\\$&')
        .split(/\r?\n/)
        .map((line) => `> ${line}`)
        .join('\n');
    return [body, sender && `Tim Gredice  \n${sender}`, original && quote]
        .filter(Boolean)
        .join('\n\n');
}
