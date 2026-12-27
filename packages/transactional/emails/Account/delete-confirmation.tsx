import { Head, Html, Preview, Section, Tailwind } from 'react-email';
import { ContentCard } from '../../components/ContentCard';
import { Divider } from '../../components/Divider';
import { GrediceLogotype } from '../../components/GrediceLogotype';
import { Header } from '../../components/Header';
import { Paragraph } from '../../components/Paragraph';
import { PrimaryButton } from '../../components/PrimaryButton';
import { GrediceDisclaimer } from '../../components/shared/GrediceDisclaimer';

export type AccountDeleteConfirmationTemplateProps = {
    email: string;
    accountLabel: string;
    confirmLink: string;
    gardenNames: string[];
    hasOtherAccounts: boolean;
    appName?: string;
    appDomain?: string;
};

export default function AccountDeleteConfirmationEmailTemplate({
    email,
    accountLabel,
    confirmLink,
    gardenNames = [],
    hasOtherAccounts,
    appName = 'Gredice',
    appDomain = 'gredice.com',
}: AccountDeleteConfirmationTemplateProps) {
    const previewText = `Potvrda brisanja računa za ${appName || 'Gredice'}`;

    return (
        <Html>
            <Head />
            <Preview>{previewText}</Preview>
            <Tailwind>
                <ContentCard>
                    <Section className="text-center">
                        <GrediceLogotype />
                    </Section>
                    <Header>Potvrda brisanja računa</Header>
                    <Paragraph>
                        Primili smo zahtjev za brisanje računa{' '}
                        <strong>{accountLabel}</strong> povezanog s adresom{' '}
                        <strong>{email}</strong>.
                    </Paragraph>
                    {gardenNames.length > 0 && (
                        <Paragraph>
                            Brisanjem računa trajno gubiš pristup{' '}
                            {gardenNames.length === 1 ? 'vrtu' : 'vrtovima'}{' '}
                            <strong>
                                {gardenNames
                                    .map((name) => `„${name}”`)
                                    .join(', ')}
                            </strong>
                            .
                        </Paragraph>
                    )}
                    <Paragraph>
                        {hasOtherAccounts
                            ? 'Tvoj profil i pristup drugim računima ostaju aktivni.'
                            : 'Ovo je tvoj jedini račun. Brisanjem računa briše se i tvoj profil.'}
                    </Paragraph>
                    <Paragraph>
                        Poveznica vrijedi 72 sata. Otvori je za pregled
                        zahtjeva. Brisanje moraš potvrditi na sljedećoj
                        stranici.
                    </Paragraph>
                    <Section className="my-[32px] text-center">
                        <PrimaryButton href={confirmLink}>
                            Pregledaj zahtjev za brisanje
                        </PrimaryButton>
                    </Section>
                    <Paragraph>
                        Ako ne želiš obrisati račun, zanemari ovu poruku. Račun
                        će ostati aktivan.
                    </Paragraph>
                    <Divider className="my-[26px]" />
                    <GrediceDisclaimer email={email} appDomain={appDomain} />
                </ContentCard>
            </Tailwind>
        </Html>
    );
}
