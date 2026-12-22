'use client';

import { getBrowserGrediceAppOrigin } from '@gredice/client';
import {
    deliveryPricePerKilometre,
    maximumDeliveryDistanceKilometres,
} from '@gredice/js/delivery';
import { Alert } from '@gredice/ui/Alert';
import { Button } from '@gredice/ui/Button';
import { GameLocationIcon } from '@gredice/ui/GameIcons';
import { Input } from '@gredice/ui/Input';
import { Check, MapPin, Search, Warning } from '@gredice/ui/icons';
import { Typography } from '@gredice/ui/Typography';
import { type ReactNode, useActionState, useId, useState } from 'react';
import { formatPrice } from '../../lib/formatPrice';

type DeliveryAvailabilityResult = {
    distanceKilometres: number;
    formattedAddress: string;
    isAvailable: boolean;
    isFree: boolean;
    price: number;
};

type CheckerFeedback =
    | { kind: 'result'; result: DeliveryAvailabilityResult }
    | { kind: 'error'; message: string; invalidAddress: boolean };

const distanceFormatter = new Intl.NumberFormat('hr-HR', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
});

function publicDeliveryQuoteEndpoint() {
    return `${getBrowserGrediceAppOrigin('delivery')}/api/public/delivery-quote`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function parseDeliveryAvailabilityResult(
    value: unknown,
): DeliveryAvailabilityResult | null {
    if (!isRecord(value)) return null;
    const { distanceKilometres, formattedAddress, isAvailable, isFree, price } =
        value;
    if (
        typeof distanceKilometres !== 'number' ||
        typeof formattedAddress !== 'string' ||
        typeof isAvailable !== 'boolean' ||
        typeof isFree !== 'boolean' ||
        typeof price !== 'number'
    ) {
        return null;
    }

    return {
        distanceKilometres,
        formattedAddress,
        isAvailable,
        isFree,
        price,
    };
}

async function calculateDeliveryAvailability(address: string) {
    const response = await fetch(publicDeliveryQuoteEndpoint(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address }),
    });
    const body: unknown = await response.json().catch(() => null);
    const result = parseDeliveryAvailabilityResult(body);
    if (response.ok && result) return result;

    if (response.status === 404) throw new Error('address-not-found');
    if (response.status === 429) throw new Error('rate-limited');
    throw new Error('service-unavailable');
}

function ResultAlert({ result }: { result: DeliveryAvailabilityResult }) {
    const distance = distanceFormatter.format(result.distanceKilometres);

    if (!result.isAvailable) {
        return (
            <Alert
                color="warning"
                startDecorator={<Warning className="size-5" />}
            >
                <strong>Dostava nije dostupna na ovu adresu.</strong>
                <p className="mt-1">
                    {result.formattedAddress} udaljena je približno {distance}{' '}
                    km vožnje od Gredice HQ-a. Dostavljamo do{' '}
                    {maximumDeliveryDistanceKilometres} km.
                </p>
            </Alert>
        );
    }

    if (result.isFree) {
        return (
            <Alert
                color="success"
                startDecorator={<Check className="size-5" />}
            >
                <strong>Dostava je dostupna i besplatna.</strong>
                <p className="mt-1">
                    {result.formattedAddress} nalazi se na području Grada
                    Zagreba.
                </p>
            </Alert>
        );
    }

    return (
        <Alert color="success" startDecorator={<Check className="size-5" />}>
            <strong>Dostava je dostupna.</strong>
            <p className="mt-1">
                {result.formattedAddress} udaljena je približno {distance} km
                vožnje. Procijenjena cijena je{' '}
                <strong>{formatPrice(result.price)}</strong> ({distance} km ×{' '}
                {formatPrice(deliveryPricePerKilometre)}/km).
            </p>
        </Alert>
    );
}

/**
 * The address checker in the delivery page hero, framed like the photo of
 * the other content page heroes.
 */
export function DeliveryAvailabilityChecker({
    visual,
}: {
    /** Decorative artwork beside the heading. */
    visual?: ReactNode;
}) {
    const [address, setAddress] = useState('');
    const [edited, setEdited] = useState(false);
    const errorId = useId();
    const [feedback, submitAction, isPending] =
        useActionState<CheckerFeedback | null>(checkAddress, null);
    const current = isPending || edited ? null : feedback;
    const error = current?.kind === 'error' ? current : null;

    async function checkAddress(): Promise<CheckerFeedback> {
        setEdited(false);
        const normalizedAddress = address.trim();
        if (normalizedAddress.length < 5) {
            return {
                kind: 'error',
                invalidAddress: true,
                message: 'Upiši ulicu, kućni broj i grad.',
            };
        }

        try {
            const result =
                await calculateDeliveryAvailability(normalizedAddress);
            return { kind: 'result', result };
        } catch (error) {
            const errorCode = error instanceof Error ? error.message : '';
            return {
                kind: 'error',
                invalidAddress: errorCode === 'address-not-found',
                message:
                    errorCode === 'address-not-found'
                        ? 'Nismo pronašli tu adresu u Hrvatskoj. Provjeri ulicu, kućni broj i grad.'
                        : errorCode === 'rate-limited'
                          ? 'Napravio/la si previše provjera u kratkom vremenu. Pokušaj ponovno za minutu.'
                          : 'Trenutno ne možemo izračunati dostavu. Pokušaj ponovno malo kasnije.',
            };
        }
    }

    return (
        <div className="overflow-hidden rounded-3xl border border-tertiary/70 bg-card text-card-foreground shadow-2xl shadow-foreground/10 md:rounded-[2rem]">
            <div className="flex items-center gap-4 bg-muted px-5 py-5 sm:px-8 sm:py-6 dark:bg-accent">
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <Typography
                        level="h4"
                        component="h2"
                        className="text-xl lg:text-2xl"
                    >
                        <GameLocationIcon
                            aria-hidden
                            className="mr-2 inline-block size-7 align-text-bottom"
                        />{' '}
                        Provjeri dostupnost i cijenu dostave
                    </Typography>
                    <Typography level="body2" secondary className="text-pretty">
                        Upiši adresu u Hrvatskoj i odmah provjeri dostavljamo li
                        do tebe te koliko bi dostava koštala.
                    </Typography>
                </div>
                {visual}
            </div>
            <div className="p-5 sm:p-8">
                <form
                    action={submitAction}
                    aria-busy={isPending}
                    className="flex flex-col gap-3 sm:flex-row sm:items-end"
                >
                    <Input
                        aria-describedby={error ? errorId : undefined}
                        aria-invalid={error?.invalidAddress}
                        autoComplete="street-address"
                        disabled={isPending}
                        fullWidth
                        label="Adresa dostave"
                        maxLength={200}
                        minLength={5}
                        name="delivery-address"
                        onChange={(event) => {
                            setAddress(event.currentTarget.value);
                            setEdited(true);
                        }}
                        placeholder="Ulica i kućni broj, grad"
                        required
                        startDecorator={
                            <MapPin className="ml-3 size-4 shrink-0 text-muted-foreground" />
                        }
                        value={address}
                    />
                    <Button
                        className="sm:shrink-0"
                        loading={isPending}
                        startDecorator={<Search className="size-4" />}
                        type="submit"
                    >
                        {error && !error.invalidAddress
                            ? 'Pokušaj ponovno'
                            : 'Izračunaj'}
                    </Button>
                </form>
                <p className="mt-2 text-xs text-muted-foreground">
                    Adresa se koristi samo za ovaj izračun i ne sprema se.
                    Konačna cijena potvrđuje se prilikom naručivanja dostave.
                </p>
                <div className="not-empty:mt-4">
                    {isPending ? (
                        <span role="status" className="sr-only">
                            Provjeravam dostupnost dostave…
                        </span>
                    ) : null}
                    {current?.kind === 'result' ? (
                        <ResultAlert result={current.result} />
                    ) : null}
                    {error ? (
                        <Alert id={errorId} color="danger">
                            {error.message}
                        </Alert>
                    ) : null}
                </div>
            </div>
        </div>
    );
}
