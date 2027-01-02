import { createPrivateKey, X509Certificate } from 'node:crypto';
import { SignedXml } from 'xml-crypto';
import { getPkcs12KeyPair } from './pkcs12';
import { computeXmlSignature } from './signXml';

// Never accept caller-supplied XML or return signed material from this check.
const probe = '<CertificateCheck Id="local-check">Gredice</CertificateCheck>';

export function checkSigningCertificate(
    credentials: { cert: string; password: string },
    now = new Date(),
) {
    const pair = getPkcs12KeyPair(credentials.cert, credentials.password);
    const certificate = new X509Certificate(pair.certPem);
    const validFrom = certificate.validFromDate;
    const validTo = certificate.validToDate;
    const keyMatches = certificate.checkPrivateKey(
        createPrivateKey(pair.keyPem),
    );
    let signatureVerified = false;
    if (keyMatches) {
        try {
            const signature = computeXmlSignature(
                probe,
                'CertificateCheck',
                pair,
            );
            const verifier = new SignedXml({ publicCert: pair.certPem });
            verifier.loadSignature(signature.getSignatureXml());
            signatureVerified =
                verifier.checkSignature(signature.getSignedXml()) &&
                verifier.getSignedReferences().length === 1;
        } catch {
            // Keep library errors and signing material on the server.
        }
    }

    return {
        issuer: certificate.toLegacyObject().issuer.CN,
        validFrom,
        validTo,
        withinValidityPeriod: validFrom <= now && now <= validTo,
        keyMatches,
        signatureVerified,
    };
}
