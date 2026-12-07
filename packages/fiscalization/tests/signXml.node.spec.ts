import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import forge from 'node-forge';
import { Agent, MockAgent } from 'undici';
import { SignedXml } from 'xml-crypto';
import { receiptRequest } from '../src/clients/requests/receiptRequest';
import { signXml } from '../src/clients/signXml';

// Disposable credentials keep the real signing path independent of CIS and
// production certificates.
const keys = forge.pki.rsa.generateKeyPair(2048);
const certificate = forge.pki.createCertificate();
certificate.publicKey = keys.publicKey;
certificate.serialNumber = '01000000000000000001';
certificate.validity.notBefore = new Date('2026-01-01T00:00:00Z');
certificate.validity.notAfter = new Date('2036-01-01T00:00:00Z');
const subject = [
    { name: 'countryName', value: 'HR' },
    { name: 'organizationName', value: 'Gredice test' },
    { shortName: 'OU', value: 'Receipt signer' },
    { name: 'commonName', value: 'Disposable receipt signer' },
];
const issuerKeys = forge.pki.rsa.generateKeyPair(2048);
const issuer = forge.pki.createCertificate();
issuer.publicKey = issuerKeys.publicKey;
issuer.serialNumber = '02';
issuer.validity = certificate.validity;
const issuerName: forge.pki.CertificateField[] = [
    { name: 'countryName', value: 'HR' },
    { name: 'organizationName', value: 'Gredice test CA' },
    {
        name: 'commonName',
        value: 'Žetva, & <Test> CA',
        // @ts-expect-error Forge's declarations use asn1.Class for this ASN.1 type.
        valueTagClass: forge.asn1.Type.UTF8,
    },
];
issuer.setSubject(issuerName);
issuer.setIssuer(issuerName);
issuer.setExtensions([{ name: 'basicConstraints', cA: true }]);
issuer.sign(issuerKeys.privateKey, forge.md.sha256.create());

certificate.setSubject(subject);
certificate.setIssuer(issuerName);
certificate.sign(issuerKeys.privateKey, forge.md.sha256.create());
const password = 'disposable-test-certificate';
const credentials = {
    cert: forge.asn1
        .toDer(
            forge.pkcs12.toPkcs12Asn1(
                keys.privateKey,
                [certificate, issuer],
                password,
            ),
        )
        .getBytes(),
    password,
};
const publicCert = forge.pki.certificateToPem(certificate);
const signatureNamespace = 'http://www.w3.org/2000/09/xmldsig#';
const request = `<?xml version="1.0" encoding="UTF-8"?>
<tns:RacunZahtjev xmlns:tns="http://www.apis-it.hr/fin/2012/types/f73">
    <tns:Zaglavlje><tns:IdPoruke>local-test</tns:IdPoruke></tns:Zaglavlje>
    <tns:Racun><tns:IznosUkupno>12.34</tns:IznosUkupno><tns:Napomena>Čuvaj vrt &amp; povrće</tns:Napomena></tns:Racun>
</tns:RacunZahtjev>`;

test('fiscalization XML signs and verifies with namespaced UTF-8 content', async () => {
    const signed = await signXml(request, 'RacunZahtjev', credentials);
    const doc = new DOMParser().parseFromString(signed, 'text/xml');
    const signatures = doc.getElementsByTagNameNS(
        signatureNamespace,
        'Signature',
    );
    assert.equal(signatures.length, 1);
    const signature = signatures.item(0);
    assert.ok(signature);

    // Signature loading and verification both parse XML internally.
    const verifier = new SignedXml({ publicCert });
    verifier.loadSignature(new XMLSerializer().serializeToString(signature));
    assert.equal(verifier.checkSignature(signed), true);
    assert.equal(verifier.getSignedReferences().length, 1);
    assert.match(
        verifier.getSignedReferences()[0] ?? '',
        /Čuvaj vrt &amp; povrće/,
    );
    assert.equal(
        verifier.checkSignature(signed.replace('12.34', '99.99')),
        false,
    );
});

test('outgoing receipt uses RSA-SHA256 and SHA-256 and rejects a changed total', async (t) => {
    const agent = new Agent();
    // Keep the mock's backing dispatcher callable after stubbing the prototype.
    agent.dispatch = agent.dispatch.bind(agent);
    const transport = new MockAgent({ agent });
    transport.disableNetConnect();
    t.after(() => transport.close());
    // The SOAP client supplies its own Agent, so route its requests to the mock.
    t.mock.method(
        Agent.prototype,
        'dispatch',
        transport.dispatch.bind(transport),
    );

    const wsdl = transport.get('https://cdn.gredice.com');
    for (const file of [
        'wsdl/FiskalizacijaService.wsdl',
        'schema/FiskalizacijaSchema.xsd',
        'schema/xmldsig-core-schema.xsd',
    ]) {
        wsdl.intercept({ path: `/fiscal/1-9-0-educ/${file}` })
            .reply(
                200,
                readFileSync(
                    resolve(__dirname, '../external/fiscal/1-9-0-educ', file),
                    'utf8',
                ),
            )
            .persist();
    }

    const fiscalNamespace = 'http://www.apis-it.hr/fin/2012/types/f73';
    const jir = '00000000-0000-4000-8000-000000000001';
    let signedXml: string | undefined;
    transport
        .get('https://cistest.apis-it.hr:8449')
        .intercept({ method: 'POST', path: '/FiskalizacijaServiceTest' })
        .reply(
            200,
            ({ body }) => {
                assert.ok(typeof body === 'string');
                signedXml = body;
                return `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
    <soap:Body><tns:RacunOdgovor xmlns:tns="${fiscalNamespace}"><tns:Jir>${jir}</tns:Jir></tns:RacunOdgovor></soap:Body>
</soap:Envelope>`;
            },
            { headers: { 'Content-Type': 'text/xml' } },
        );

    const result = await receiptRequest(
        {
            date: new Date('2026-12-01T10:00:00Z'),
            receiptNumber: '1',
            totalAmount: 12.34,
        },
        {
            userSettings: {
                pin: '00000000000',
                useVat: false,
                receiptNumberOnDevice: false,
                environment: 'educ',
                credentials,
            },
            posSettings: { premiseId: 'TEST', posId: '1' },
            posUser: { posPin: '00000000000' },
        },
    );
    assert.ok(result.success);
    assert.equal(result.jir, jir);
    transport.assertNoPendingInterceptors();
    assert.ok(signedXml);

    const doc = new DOMParser().parseFromString(signedXml, 'text/xml');
    const signatures = doc.getElementsByTagNameNS(
        signatureNamespace,
        'Signature',
    );
    assert.equal(signatures.length, 1);
    const signature = signatures.item(0);
    assert.ok(signature);
    assert.equal(
        signature
            .getElementsByTagNameNS(signatureNamespace, 'SignatureMethod')
            .item(0)
            ?.getAttribute('Algorithm'),
        'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
    );
    assert.equal(
        signature
            .getElementsByTagNameNS(signatureNamespace, 'DigestMethod')
            .item(0)
            ?.getAttribute('Algorithm'),
        'http://www.w3.org/2001/04/xmlenc#sha256',
    );
    const digestValue = signature
        .getElementsByTagNameNS(signatureNamespace, 'DigestValue')
        .item(0)?.textContent;
    assert.ok(digestValue);
    assert.equal(Buffer.from(digestValue, 'base64').length, 32);
    assert.equal(
        signature
            .getElementsByTagNameNS(signatureNamespace, 'X509IssuerName')
            .item(0)?.textContent,
        String.raw`CN=Žetva\, & \<Test\> CA,O=Gredice test CA,C=HR`,
    );
    assert.equal(
        signature
            .getElementsByTagNameNS(signatureNamespace, 'X509SerialNumber')
            .item(0)?.textContent,
        '4722366482869645213697',
    );

    const serializer = new XMLSerializer();
    const verifier = new SignedXml({
        publicCert: forge.pki.publicKeyToPem(keys.publicKey),
    });
    verifier.loadSignature(serializer.serializeToString(signature));
    assert.equal(verifier.checkSignature(signedXml), true);

    const total = doc
        .getElementsByTagNameNS(fiscalNamespace, 'IznosUkupno')
        .item(0);
    assert.ok(total);
    assert.equal(total.textContent, '12.34');
    assert.equal(
        verifier.checkSignature(serializer.serializeToString(doc)),
        true,
    );
    total.textContent = '99.99';
    assert.equal(
        verifier.checkSignature(serializer.serializeToString(doc)),
        false,
    );
});

test('XML transform chains preserve parsing and reject malformed octets', () => {
    const transformUri = 'urn:gredice:test:xml-octets';
    class XmlOctetsTransform {
        getAlgorithmName() {
            return transformUri;
        }
        process() {
            return '<Amount>12.34</Amount>';
        }
    }
    const signer = new SignedXml({
        privateKey: forge.pki.privateKeyToPem(keys.privateKey),
        publicCert,
        canonicalizationAlgorithm: 'http://www.w3.org/2001/10/xml-exc-c14n#',
        signatureAlgorithm: 'http://www.w3.org/2000/09/xmldsig#rsa-sha1',
    });
    signer.CanonicalizationAlgorithms[transformUri] = XmlOctetsTransform;
    signer.addReference({
        xpath: "//*[local-name(.)='RacunZahtjev']",
        transforms: [transformUri, 'http://www.w3.org/2001/10/xml-exc-c14n#'],
        digestAlgorithm: 'http://www.w3.org/2000/09/xmldsig#sha1',
    });
    signer.computeSignature(request);
    const verifier = new SignedXml({ publicCert });
    verifier.CanonicalizationAlgorithms[transformUri] = XmlOctetsTransform;
    verifier.loadSignature(signer.getSignatureXml());
    assert.equal(verifier.checkSignature(signer.getSignedXml()), true);

    class MalformedOctetsTransform extends XmlOctetsTransform {
        process() {
            return '<Amount><Broken></Amount>';
        }
    }
    verifier.CanonicalizationAlgorithms[transformUri] =
        MalformedOctetsTransform;
    assert.throws(
        () => verifier.checkSignature(signer.getSignedXml()),
        /not well-formed XML|ParseError|end tag name/,
    );
});
