import type { SocialProvider } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Card } from '@gredice/ui/Card';
import { Down, ExternalLink } from '@gredice/ui/icons';
import {
    credentialOptions,
    socialProviderEnvVar,
} from '../../../../../../src/social/providers/setupAccess';
import { accountSetupGuide } from '../../../../../../src/social/providers/setupGuide';
import { SetupStepTitle } from '../../_components/SetupStepTitle';
import { SocialSetupCheck } from './SocialSetupCheck';

export function SocialProviderInstructions({
    provider,
    accountKey,
    destination,
    allowed,
    canCheck,
    viaBuffer,
}: {
    provider: SocialProvider;
    accountKey: string;
    destination: string;
    allowed: string;
    canCheck: boolean;
    viaBuffer: boolean;
}) {
    const guide = accountSetupGuide(provider, viaBuffer);
    const prefix = socialProviderEnvVar(
        provider,
        '',
        accountKey || 'brand-main',
    );
    const directMeta =
        !viaBuffer && (provider === 'facebook' || provider === 'instagram');
    const credentials = viaBuffer
        ? [['PUBLISH_VIA=buffer', 'BUFFER_API_KEY']]
        : directMeta
          ? [['PUBLISH_VIA=direct', 'ACCESS_TOKEN']]
          : credentialOptions(provider);
    return (
        <Card className="min-w-0 space-y-4 p-4 text-sm wrap-anywhere">
            <SetupStepTitle step={3}>Provjeri postavke slanja</SetupStepTitle>
            <p>{guide.access}</p>
            <Button
                href={guide.docsUrl}
                navigation="document"
                target="_blank"
                rel="noreferrer"
                variant="link"
                className="h-auto text-left whitespace-normal"
                endDecorator={
                    <ExternalLink aria-hidden className="size-3.5 shrink-0" />
                }
            >
                {guide.docs}
            </Button>
            <SocialSetupCheck
                key={JSON.stringify([
                    accountKey,
                    destination,
                    allowed,
                    viaBuffer,
                ])}
                directMeta={directMeta}
                provider={provider}
                accountKey={accountKey}
                destination={destination}
                allowed={allowed}
                canCheck={canCheck}
            />
            <details className="group border-t pt-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-medium [&::-webkit-details-marker]:hidden">
                    Upute za administratora
                    <Down
                        aria-hidden
                        className="size-4 shrink-0 group-open:rotate-180"
                    />
                </summary>
                <div className="mt-3 space-y-2 text-sm text-muted-foreground">
                    <p>
                        U okruženju aplikacije postavi varijable za ovaj račun.
                        Tajne čuvaj samo na poslužitelju.
                    </p>
                    {!accountKey && <p>Primjer za ključ brand-main</p>}
                    <div className="space-y-2 rounded-md bg-muted/60 p-3 text-xs text-foreground">
                        {credentials.map((fields, index) => (
                            <div key={fields[0]}>
                                {index > 0 && (
                                    <p className="my-2 text-muted-foreground">
                                        ili
                                    </p>
                                )}
                                {fields.map((field) => (
                                    <code key={field} className="block">
                                        {prefix}
                                        {field}
                                    </code>
                                ))}
                            </div>
                        ))}
                        <div className="border-t pt-2">
                            <code className="block">
                                {prefix}ALLOWED_DESTINATIONS
                            </code>
                            {provider === 'linkedin' && (
                                <code className="block">
                                    {prefix}API_VERSION
                                </code>
                            )}
                            <code className="block">{prefix}ENABLED</code>
                        </div>
                    </div>
                    {directMeta && (
                        <p>
                            U ALLOWED_DESTINATIONS upiši brojčani ID odredišta.
                            Pri prelasku s Buffera zadrži kanal i ključ za
                            ostale račune. Prije promjene provjeri zakazane
                            objave.
                        </p>
                    )}
                    {viaBuffer && provider !== 'tiktok' && (
                        <p>
                            U ALLOWED_DESTINATIONS spremi oznaku kanala s
                            prefiksom <code>buffer:</code>. Ako isti račun već
                            ima ključ na TikToku, umjesto novog ključa postavi{' '}
                            <code>{prefix}BUFFER_KEY_PROVIDER=tiktok</code>.
                        </p>
                    )}
                    {provider === 'tiktok' && (
                        <>
                            <p>
                                Za Buffer dopusti čitanje računa i objava,
                                pisanje objava te čitanje i prijenos medija
                                (account:read, posts:read, posts:write,
                                assets:read, assets:write). U
                                ALLOWED_DESTINATIONS upiši točnu oznaku profila
                                s @.
                            </p>
                            <p>
                                Za postojeći TikTok Direct Post koristi
                                PUBLISH_VIA=direct, ACCESS_TOKEN i
                                PRIVACY_LEVEL. Zadana vidljivost „Samo ja”
                                vrijedi samo za Direct Post.
                            </p>
                        </>
                    )}
                    <p>
                        Odredišta odvoji zarezima. Postavi ENABLED na true tek
                        kad pripremiš pristup. Kad poslužitelj učita nove
                        postavke, ponovi provjeru.
                    </p>
                    <p>
                        Za svaku varijablu koja nedostaje Gredice traže
                        zajedničku vrijednost platforme bez ključa računa.
                    </p>
                </div>
            </details>
        </Card>
    );
}
