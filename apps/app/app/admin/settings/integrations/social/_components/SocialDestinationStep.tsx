import type { SocialProvider } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { Down } from '@gredice/ui/icons';
import { useState } from 'react';
import {
    destinationError,
    parseSetupDestinations,
} from '../../../../../../src/social/providers/setupDestinations';
import { accountSetupGuide } from '../../../../../../src/social/providers/setupGuide';
import { SettingsCardBody } from '../../../_components/SettingsCardBody';
import { SetupStepTitle } from '../../_components/SetupStepTitle';
import { SocialDestinationFields } from './SocialDestinationFields';
import { SocialDestinationPreview } from './SocialDestinationPreview';
import { SocialTargetChoice } from './SocialTargetChoice';

type Destinations = {
    defaultDestination: string;
    allowedDestinations: string;
};

export function SocialDestinationStep({
    provider,
    viaBuffer,
    switchRoute,
    values,
    onChange,
    isPending = false,
}: {
    provider: SocialProvider;
    viaBuffer: boolean;
    switchRoute: (buffer: boolean) => void;
    values: Destinations;
    onChange: (patch: Partial<Destinations>) => void;
    isPending?: boolean;
}) {
    const guide = accountSetupGuide(provider, viaBuffer);
    const meta = provider === 'instagram' || provider === 'facebook';
    const [showAllowed, setShowAllowed] = useState(
        Boolean(values.allowedDestinations),
    );
    const { destination, allowed, issue } = parseSetupDestinations(
        provider,
        values.defaultDestination,
        values.allowedDestinations,
        viaBuffer ? 'buffer' : 'direct',
    );
    const hasTarget =
        values.defaultDestination.trim() || values.allowedDestinations.trim();
    return (
        <SettingsCardBody>
            <SetupStepTitle step={1}>{guide.title}</SetupStepTitle>
            {meta && (
                <fieldset disabled={isPending}>
                    <SocialTargetChoice
                        label="Način slanja"
                        choices={[
                            ['direct', 'Izravno putem Mete'],
                            ['buffer', 'Putem Buffera'],
                        ]}
                        value={viaBuffer ? 'buffer' : 'direct'}
                        onChange={(choice) => switchRoute(choice === 'buffer')}
                    />
                </fieldset>
            )}
            <p className="text-sm text-muted-foreground">{guide.instruction}</p>
            <fieldset disabled={isPending} className="min-w-0 space-y-3">
                {viaBuffer && meta ? (
                    <>
                        <Button
                            href="https://publish.buffer.com/settings/channels"
                            navigation="document"
                            target="_blank"
                            rel="noreferrer"
                            variant="outlined"
                            size="sm"
                        >
                            Otvori kanale u Bufferu
                        </Button>
                        <Input
                            label={guide.destination}
                            placeholder={guide.example}
                            value={values.defaultDestination}
                            autoComplete="off"
                            fullWidth
                            onChange={(event) =>
                                onChange({
                                    defaultDestination: event.target.value,
                                })
                            }
                            helperText="Zalijepi adresu kanala ili spremljenu oznaku s prefiksom „buffer:“."
                        />
                    </>
                ) : (
                    <SocialDestinationFields
                        provider={provider}
                        value={values.defaultDestination}
                        onChange={(value) =>
                            onChange({ defaultDestination: value })
                        }
                    />
                )}
            </fieldset>
            {destination && !destinationError(provider, destination) && (
                <SocialDestinationPreview
                    provider={provider}
                    target={destination}
                />
            )}
            {(provider === 'whatsapp' || provider === 'reddit') &&
                destination &&
                !issue &&
                !allowed.length && (
                    <Button
                        type="button"
                        className="max-w-full whitespace-normal"
                        disabled={isPending}
                        variant="outlined"
                        size="sm"
                        onClick={() => {
                            setShowAllowed(true);
                            onChange({ allowedDestinations: destination });
                        }}
                    >
                        {provider === 'whatsapp'
                            ? 'Dopusti slanje samo na ovaj broj'
                            : 'Dopusti objave samo u ovoj zajednici'}
                    </Button>
                )}
            <details
                className="group text-sm"
                open={showAllowed}
                onToggle={(event) => setShowAllowed(event.currentTarget.open)}
            >
                <summary className="flex cursor-pointer list-none items-center gap-2 font-medium [&::-webkit-details-marker]:hidden">
                    <Down
                        aria-hidden
                        className="size-4 shrink-0 text-muted-foreground group-open:rotate-180"
                    />
                    {guide.allowed}{' '}
                    {allowed.length ? `(${allowed.length})` : ''}
                </summary>
                <div className="mt-2 space-y-1">
                    <textarea
                        name="allowedDestinations"
                        value={values.allowedDestinations}
                        readOnly={isPending}
                        onChange={(event) =>
                            onChange({
                                allowedDestinations: event.target.value,
                            })
                        }
                        aria-label={guide.allowed}
                        rows={3}
                        placeholder={guide.example}
                        className="block w-full rounded-md border border-input bg-field px-3 py-2 text-sm outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                    />
                    <p className="text-xs text-muted-foreground">
                        Upiši po jednu vrijednost u svaki red, uključujući
                        zadanu. Prazan popis prepušta ograničenja poslužitelju.
                    </p>
                </div>
            </details>
            {hasTarget && issue && (
                <p
                    className="text-sm text-red-700 dark:text-red-300"
                    role="alert"
                >
                    {issue}
                </p>
            )}
        </SettingsCardBody>
    );
}
