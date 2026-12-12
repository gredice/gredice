import type { SocialProvider } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Down } from '@gredice/ui/icons';
import { useState } from 'react';
import {
    destinationError,
    parseSetupDestinations,
} from '../../../../../../src/social/providers/setupDestinations';
import { socialProviderSetupGuides } from '../../../../../../src/social/providers/setupGuide';
import { SettingsCardBody } from '../../../_components/SettingsCardBody';
import { SetupStepTitle } from '../../_components/SetupStepTitle';
import { SocialDestinationFields } from './SocialDestinationFields';
import { SocialDestinationPreview } from './SocialDestinationPreview';

type Destinations = {
    defaultDestination: string;
    allowedDestinations: string;
};

export function SocialDestinationStep({
    provider,
    values,
    onChange,
    isPending = false,
}: {
    provider: SocialProvider;
    values: Destinations;
    onChange: (patch: Partial<Destinations>) => void;
    isPending?: boolean;
}) {
    const guide = socialProviderSetupGuides[provider];
    const [showAllowed, setShowAllowed] = useState(
        Boolean(values.allowedDestinations),
    );
    const { destination, allowed, issue } = parseSetupDestinations(
        provider,
        values.defaultDestination,
        values.allowedDestinations,
    );
    const hasTarget =
        values.defaultDestination.trim() || values.allowedDestinations.trim();
    return (
        <SettingsCardBody>
            <SetupStepTitle step={1}>{guide.title}</SetupStepTitle>
            <p className="text-sm text-muted-foreground">{guide.instruction}</p>
            <fieldset disabled={isPending} className="min-w-0 space-y-3">
                <SocialDestinationFields
                    provider={provider}
                    value={values.defaultDestination}
                    onChange={(value) =>
                        onChange({ defaultDestination: value })
                    }
                />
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
