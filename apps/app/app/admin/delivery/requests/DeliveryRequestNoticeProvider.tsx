'use client';

import { Button } from '@gredice/ui/Button';
import { Modal } from '@gredice/ui/Modal';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { createContext, type ReactNode, useContext, useState } from 'react';

const DeliveryRequestNoticeContext = createContext<(message: string) => void>(
    () => {},
);

export function useDeliveryRequestNotice() {
    return useContext(DeliveryRequestNoticeContext);
}

// A saved change can move the request to another group or out of the filtered
// list. What the admin still has to do about it must not disappear with it.
export function DeliveryRequestNoticeProvider({
    children,
}: {
    children: ReactNode;
}) {
    const [message, setMessage] = useState<string | null>(null);

    function close() {
        setMessage(null);
    }

    return (
        <DeliveryRequestNoticeContext value={setMessage}>
            {children}
            {message && (
                <Modal
                    open
                    title="Obavijest nije poslana"
                    description={message}
                    hideClose
                    onOpenChange={close}
                >
                    <Stack spacing={4}>
                        <Typography level="h5">
                            Obavijest nije poslana
                        </Typography>
                        <Typography level="body2">{message}</Typography>
                        <Button className="self-end" onClick={close}>
                            Zatvori
                        </Button>
                    </Stack>
                </Modal>
            )}
        </DeliveryRequestNoticeContext>
    );
}
