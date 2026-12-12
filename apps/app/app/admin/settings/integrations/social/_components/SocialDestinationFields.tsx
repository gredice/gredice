import type { SocialProvider } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { ExternalLink } from '@gredice/ui/icons';
import { useState } from 'react';
import {
    destinationError,
    normalizeDestination,
} from '../../../../../../src/social/providers/setupDestinations';
import { socialProviderSetupGuides } from '../../../../../../src/social/providers/setupGuide';
import { SocialTargetChoice } from './SocialTargetChoice';

export function SocialDestinationFields({
    provider,
    value,
    onChange,
}: {
    provider: SocialProvider;
    value: string;
    onChange: (value: string) => void;
}) {
    const guide = socialProviderSetupGuides[provider];
    const [author, setAuthor] = useState(
        value.startsWith('urn:li:person:') ? 'person' : 'organization',
    );
    const [customThread, setCustomThread] = useState(value !== 'me');
    const target = normalizeDestination(provider, value);
    const valid = target && !destinationError(provider, target);
    const input = {
        label: guide.destination,
        placeholder: guide.example,
        value,
        fullWidth: true,
        autoComplete: 'off',
        onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
            onChange(event.target.value),
    };
    switch (provider) {
        case 'linkedin': {
            const id = value.replace(/^urn:li:(organization|person):/, '');
            const company = author === 'organization';
            return (
                <>
                    <SocialTargetChoice
                        label="Vrsta autora"
                        choices={[
                            ['organization', 'Tvrtka'],
                            ['person', 'Osobni profil'],
                        ]}
                        value={author}
                        onChange={(kind) => {
                            setAuthor(kind);
                            onChange(id ? `urn:li:${kind}:${id}` : '');
                        }}
                    />
                    <Input
                        label={company ? 'ID organizacije' : 'ID člana'}
                        helperText={
                            company
                                ? 'U prikazu stranice za administratore kopiraj broj iza /company/ u adresi.'
                                : 'Upotrijebi ID člana iz LinkedIn API-ja za prijavljenog korisnika. Javno ime iz adrese profila nije ID.'
                        }
                        placeholder={company ? '123456' : 'aBcD123'}
                        value={id}
                        onChange={(event) => {
                            const raw = event.target.value.trim();
                            const urn = /^urn:li:(organization|person):/.exec(
                                raw,
                            );
                            if (urn) setAuthor(urn[1]);
                            onChange(
                                !raw || urn ? raw : `urn:li:${author}:${raw}`,
                            );
                        }}
                        fullWidth
                    />
                </>
            );
        }
        case 'google_business': {
            const parts = /^accounts\/([^/]*)\/locations\/(.*)$/.exec(value);
            const account = parts?.[1] ?? value;
            const location = parts?.[2] ?? '';
            function setLocation(accountId: string, locationId: string) {
                const path = [accountId.trim(), locationId.trim()].find(
                    (item) => /^accounts\/\d+\/locations\/\d+$/.test(item),
                );
                const first = accountId.trim().replace(/^accounts\//, '');
                const second = locationId.trim().replace(/^locations\//, '');
                onChange(
                    path ??
                        (first || second
                            ? `accounts/${first}/locations/${second}`
                            : ''),
                );
            }
            return (
                <div className="grid gap-3 @lg/account:grid-cols-2">
                    <div className="space-y-1">
                        <Input
                            label="ID poslovnog računa"
                            value={account}
                            onChange={(e) =>
                                setLocation(e.target.value, location)
                            }
                            inputMode="numeric"
                            placeholder="123"
                            helperText="Broj iza accounts/ u polju name."
                            fullWidth
                        />
                        <Button
                            variant="link"
                            href="https://developers.google.com/my-business/reference/accountmanagement/rest/v1/accounts/list"
                            navigation="document"
                            target="_blank"
                            rel="noreferrer"
                            endDecorator={
                                <ExternalLink
                                    className="size-3.5"
                                    aria-hidden
                                />
                            }
                        >
                            Popis računa
                        </Button>
                    </div>
                    <div className="space-y-1">
                        <Input
                            label="ID lokacije"
                            value={location}
                            onChange={(e) =>
                                setLocation(account, e.target.value)
                            }
                            inputMode="numeric"
                            placeholder="456"
                            helperText="Broj iza locations/ u polju name."
                            fullWidth
                        />
                        <Button
                            variant="link"
                            href="https://developers.google.com/my-business/reference/businessinformation/rest/v1/accounts.locations/list"
                            navigation="document"
                            target="_blank"
                            rel="noreferrer"
                            endDecorator={
                                <ExternalLink
                                    className="size-3.5"
                                    aria-hidden
                                />
                            }
                        >
                            Popis lokacija
                        </Button>
                        <p className="text-xs text-muted-foreground">
                            Za parent unesi{' '}
                            <code className="select-all">
                                {/^\d+$/.test(account)
                                    ? `accounts/${account}`
                                    : 'accounts/ID'}
                            </code>
                            , a za readMask{' '}
                            <code className="select-all">name,title</code>.
                        </p>
                    </div>
                </div>
            );
        }
        case 'threads':
            return (
                <>
                    <SocialTargetChoice
                        label="Threads profil"
                        choices={[
                            ['me', 'Moj profil'],
                            ['custom', 'Unesi ID'],
                        ]}
                        value={customThread ? 'custom' : 'me'}
                        onChange={(choice) => {
                            setCustomThread(choice === 'custom');
                            onChange(choice === 'custom' ? '' : 'me');
                        }}
                    />
                    {customThread ? (
                        <Input
                            {...input}
                            inputMode="numeric"
                            helperText="Kopiraj id iz odgovora Threads API-ja za /me?fields=id,username."
                        />
                    ) : (
                        <p className="text-sm">
                            Oznaka <code>me</code> automatski koristi profil
                            koji je odobrio pristup aplikaciji.
                        </p>
                    )}
                </>
            );
        case 'facebook':
        case 'instagram': {
            const instagram = provider === 'instagram';
            return (
                <>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/50 px-3 py-2">
                        <code className="select-all text-xs wrap-anywhere">
                            {instagram
                                ? 'me/accounts?fields=name,instagram_business_account'
                                : 'me/accounts?fields=name,id'}
                        </code>
                        <Button
                            href="https://developers.facebook.com/tools/explorer/"
                            navigation="document"
                            target="_blank"
                            rel="noreferrer"
                            size="sm"
                            variant="outlined"
                            endDecorator={
                                <ExternalLink
                                    aria-hidden
                                    className="size-3.5"
                                />
                            }
                        >
                            Graph API Explorer
                        </Button>
                    </div>
                    <div className="space-y-1 text-xs text-muted-foreground">
                        <p>Primjer odgovora za stranicu Gredice</p>
                        <div className="border-l-2 pl-3 font-mono">
                            <p>name: Gredice</p>
                            {instagram && (
                                <>
                                    <p>id: 1234567890</p>
                                    <p>instagram_business_account</p>
                                </>
                            )}
                            <p className={instagram ? 'pl-4' : ''}>
                                <strong className="rounded-sm bg-green-100 px-1 text-green-900 dark:bg-green-950 dark:text-green-200">
                                    id: {guide.example}
                                </strong>{' '}
                                ← {instagram ? 'Instagram' : 'Facebook'}
                            </p>
                        </div>
                    </div>
                    <Input
                        {...input}
                        inputMode="numeric"
                        helperText={
                            instagram
                                ? 'Kopiraj id unutar instagram_business_account. Ako polja nema, provjeri je li profesionalni profil povezan sa stranicom.'
                                : 'Kopiraj id uz naziv stranice. ID osobnog profila ovdje neće raditi.'
                        }
                    />
                </>
            );
        }
        case 'whatsapp':
            return (
                <>
                    <div className="rounded-md border p-3 text-sm">
                        <p className="font-medium">Pošiljatelj</p>
                        <p className="text-muted-foreground">
                            Poslovni broj iz postavki WhatsApp Cloud API-ja.
                            Njegov Phone Number ID provjeri u trećem koraku.
                        </p>
                    </div>
                    <Input
                        {...input}
                        type="tel"
                        helperText="Razmake, crtice i znak + uklonit ćemo prije spremanja."
                    />
                </>
            );
        case 'reddit':
            return (
                <Input
                    {...input}
                    helperText="Primjerice, za reddit.com/r/gardening spremit ćemo gardening."
                />
            );
        case 'x':
            return (
                <Input
                    {...input}
                    helperText={
                        valid
                            ? `Poveznice na objave počinjat će s https://x.com/${target.replace(/^@/, '')}/status/`
                            : 'Primjer poveznice na profil je https://x.com/gredice.'
                    }
                />
            );
        case 'tiktok':
            return (
                <>
                    <Button
                        href="https://publish.buffer.com/settings/channels"
                        navigation="document"
                        variant="link"
                        target="_blank"
                        rel="noreferrer"
                        endDecorator={
                            <ExternalLink aria-hidden className="size-3.5" />
                        }
                    >
                        Otvori kanale u Bufferu
                    </Button>
                    <Input
                        {...input}
                        helperText="Oznaka se mora podudarati s jednim TikTok kanalom u Bufferu."
                    />
                    <div className="space-y-1 rounded-md border p-3 text-sm">
                        <p className="font-medium">Automatska objava</p>
                        <p className="text-muted-foreground">
                            Odaberi jedan video ili do deset fotografija.
                            Vrijeme objave postavi samo u Gredicama. Za
                            dodavanje glazbe iz TikTokove zbirke koristi opciju
                            Notify Me u Bufferu.
                        </p>
                    </div>
                </>
            );
    }
}
