import type { SocialProvider } from '@gredice/storage';

export function isMetaBufferDestination(value: string) {
    return /^buffer:[a-f0-9]{24}$/.test(value);
}

export function normalizeDestination(provider: SocialProvider, input: string) {
    const value = input.trim();
    switch (provider) {
        case 'instagram':
        case 'facebook': {
            const id =
                /^(?:https:\/\/publish\.buffer\.com\/channels\/([0-9a-f]{24})\/(?:settings|schedule|queue)\/?(?:[?#].*)?|buffer:([0-9a-f]{24}))$/i.exec(
                    value,
                );
            return id ? `buffer:${(id[1] || id[2]).toLowerCase()}` : value;
        }
        case 'reddit':
            return (
                /^(?:(?:(?:https?:\/\/)?(?:www\.)?reddit\.com)?\/?r\/)?(\w+)\/?(?:[?#].*)?$/i.exec(
                    value,
                )?.[1] ?? value
            );
        case 'whatsapp':
            return (
                value.replace(/^(?:\+|00)/, '').replace(/[\s()-]/g, '') || value
            );
        case 'x': {
            const profile =
                /^(?:https?:\/\/)?(?:www\.)?(?:x|twitter)\.com\/@?(\w+)\/?(?:[?#].*)?$/i.exec(
                    value,
                );
            return profile ? `@${profile[1]}` : value;
        }
        case 'tiktok':
            return (
                /^(?:https?:\/\/)?(?:www\.)?tiktok\.com\/(@[\w.-]+)\/?(?:[?#].*)?$/i.exec(
                    value,
                )?.[1] ?? value
            );
        default:
            return value;
    }
}

export function destinationError(provider: SocialProvider, value: string) {
    switch (provider) {
        case 'reddit':
            if (!/^\w+$/.test(value))
                return 'Unesi naziv zajednice, npr. r/gardening.';
            break;
        case 'facebook':
            if (isMetaBufferDestination(value)) break;
            if (value.includes('buffer'))
                return 'Kopiraj cijelu poveznicu iz postavki kanala u Bufferu.';
            if (!/^\d+$/.test(value))
                return 'Kopiraj brojčani ID stranice iz polja id.';
            break;
        case 'instagram':
            if (isMetaBufferDestination(value)) break;
            if (value.includes('buffer'))
                return 'Kopiraj cijelu poveznicu iz postavki kanala u Bufferu.';
            if (!/^\d+$/.test(value))
                return 'Kopiraj broj iz polja instagram_business_account.id.';
            break;
        case 'google_business':
            if (!/^accounts\/\d+\/locations\/\d+$/.test(value))
                return 'Unesi brojčani ID računa i lokacije, npr. accounts/123/locations/456.';
            break;
        case 'linkedin':
            if (!/^urn:li:(?:person|organization):[a-zA-Z0-9_-]+$/.test(value))
                return 'Unesi ID člana ili tvrtke, npr. urn:li:organization:123456.';
            break;
        case 'threads':
            if (!/^(?:me|\d+)$/.test(value))
                return 'Odaberi vlastiti profil (me) ili unesi brojčani ID profila.';
            break;
        case 'whatsapp':
            if (!/^[1-9]\d{6,14}$/.test(value))
                return 'Provjeri broj primatelja i pozivni broj države, npr. +385 91 123 4567.';
            break;
        case 'x':
            if (!/^@?\w+$/.test(value))
                return 'Unesi korisničko ime s mreže X, npr. @gredice.';
            break;
        case 'tiktok':
            if (!/^@?[\w.-]+$/.test(value))
                return 'Unesi oznaku TikTok profila, npr. @gredice.';
            break;
    }
    return null;
}

function parseAllowedDestinations(provider: SocialProvider, text: string) {
    return [
        ...new Set(
            text
                .split(/[\n,]/)
                .map((part) => part.trim())
                .filter(Boolean)
                .map((part) => normalizeDestination(provider, part)),
        ),
    ];
}

function validateDestinations(
    provider: SocialProvider,
    destination: string,
    allowed: string[],
) {
    if (!destination && !allowed.length)
        return 'Unesi zadano odredište ili barem jedno dopušteno odredište.';
    if (destination) {
        const error = destinationError(provider, destination);
        if (error) return error;
    }
    for (const [index, item] of allowed.entries()) {
        const error = destinationError(provider, item);
        if (error)
            return `Provjeri stavku ${index + 1} na popisu dopuštenih odredišta. ${error}`;
    }
    if (
        (provider === 'facebook' || provider === 'instagram') &&
        allowed.some(
            (item) =>
                isMetaBufferDestination(item) !==
                isMetaBufferDestination(destination || allowed[0]),
        )
    ) {
        return 'Na istom računu koristi samo Buffer kanale ili samo ID-jeve iz Mete.';
    }
    if (destination && allowed.length && !allowed.includes(destination)) {
        return 'Dodaj zadano odredište na popis dopuštenih odredišta ili odaberi jedno s popisa.';
    }
    return null;
}

export function parseSetupDestinations(
    provider: SocialProvider,
    input: string,
    list: string,
    route?: string,
) {
    const destination = normalizeDestination(provider, input);
    const allowed = parseAllowedDestinations(provider, list);
    const target = destination || allowed[0];
    const meta = provider === 'instagram' || provider === 'facebook';
    let issue = validateDestinations(provider, destination, allowed);
    if (
        meta &&
        target &&
        route === 'buffer' &&
        !isMetaBufferDestination(target)
    ) {
        issue = 'Kopiraj poveznicu iz postavki kanala u Bufferu.';
    }
    if (
        meta &&
        target &&
        route === 'direct' &&
        isMetaBufferDestination(target)
    ) {
        issue = 'Za ovu poveznicu odaberi slanje putem Buffera.';
    }
    return {
        destination,
        allowed,
        issue,
    };
}
