'use client';

import { TimeRange } from '@gredice/ui/LocalDateTime';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type { DeliveryRequestActionData } from './DeliveryRequestTypes';

export function DeliveryRequestRestoreConfirm({
    label,
    mode,
    onClose,
    onConfirm,
    slot,
}: {
    label: string;
    mode: DeliveryRequestActionData['mode'];
    onClose: () => void;
    onConfirm: () => void;
    slot: DeliveryRequestActionData['slot'];
}) {
    const time = slot && (
        <TimeRange startAt={slot.startAt} endAt={slot.endAt} />
    );
    const isSlotAhead = slot && new Date(slot.endAt) > new Date();

    return (
        <ModalConfirm
            open
            title="Vraćanje otkazanog zahtjeva"
            header={`Vratiti zahtjev za „${label}” u potvrđeno?`}
            confirmLabel="Vrati u potvrđeno"
            onOpenChange={onClose}
            onConfirm={onConfirm}
        >
            <Stack spacing={2}>
                <Typography level="body2">
                    {mode === 'pickup'
                        ? 'Kupac sada vidi da je preuzimanje otkazano. Kupac će dobiti obavijest da je ponovno potvrđeno'
                        : 'Kupac sada vidi da je dostava otkazana. Kupac će dobiti obavijest da je ponovno potvrđena'}
                    {isSlotAhead ? (
                        <> za {time}.</>
                    ) : (
                        ' i da ćemo novi termin javiti naknadno.'
                    )}
                </Typography>
                {slot && !isSlotAhead && (
                    <Typography level="body2">
                        Termin {time} je već prošao. Nakon vraćanja odaberi novi
                        termin.
                    </Typography>
                )}
            </Stack>
        </ModalConfirm>
    );
}
