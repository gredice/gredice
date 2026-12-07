import forge from 'node-forge';

const { asn1, util } = forge;

const attributeNames = new Map([
    ['2.5.4.3', 'CN'],
    ['2.5.4.6', 'C'],
    ['2.5.4.7', 'L'],
    ['2.5.4.8', 'ST'],
    ['2.5.4.9', 'STREET'],
    ['2.5.4.10', 'O'],
    ['2.5.4.11', 'OU'],
    ['0.9.2342.19200300.100.1.1', 'UID'],
    ['0.9.2342.19200300.100.1.25', 'DC'],
]);

const stringTypes = new Set([
    asn1.Type.BMPSTRING,
    asn1.Type.IA5STRING,
    asn1.Type.PRINTABLESTRING,
    asn1.Type.UTF8,
]);

function formatAttribute(attribute: forge.asn1.Asn1): string {
    if (!Array.isArray(attribute.value)) {
        throw new Error('Invalid certificate issuer attribute.');
    }
    const [identifier, value] = attribute.value;
    if (typeof identifier?.value !== 'string' || !value) {
        throw new Error('Invalid certificate issuer attribute.');
    }

    const oid = asn1.derToOid(identifier.value);
    const name = attributeNames.get(oid);
    if (
        !name ||
        typeof value.value !== 'string' ||
        !stringTypes.has(value.type)
    ) {
        return `${name ?? oid}=#${asn1.toDer(value).toHex()}`;
    }

    const text =
        value.type === asn1.Type.UTF8
            ? util.decodeUtf8(value.value)
            : value.value;
    const escaped = text
        .replace(/[\\",+<>;]/g, '\\$&')
        .replace(/^[ #]| $/g, '\\$&')
        .replace(/\p{Cc}/gu, (character) =>
            Buffer.from(character).toString('hex').replace(/../g, '\\$&'),
        );
    return `${name}=${escaped}`;
}

export function formatIssuerName(tbsCertificate: forge.asn1.Asn1): string {
    const fields = tbsCertificate.value;
    if (!Array.isArray(fields)) {
        throw new Error('Invalid certificate fields.');
    }

    // The issuer follows the optional version, serial number, and algorithm.
    const hasVersion = fields[0]?.tagClass === asn1.Class.CONTEXT_SPECIFIC;
    const issuer = fields[hasVersion ? 3 : 2];
    if (!issuer || !Array.isArray(issuer.value)) {
        throw new Error('Invalid certificate issuer.');
    }

    // RFC 4514 writes the RDN sequence in reverse order and preserves sets.
    return issuer.value
        .toReversed()
        .map((rdn) => {
            if (!Array.isArray(rdn.value)) {
                throw new Error('Invalid certificate issuer name.');
            }
            return rdn.value.map(formatAttribute).join('+');
        })
        .join(',');
}
