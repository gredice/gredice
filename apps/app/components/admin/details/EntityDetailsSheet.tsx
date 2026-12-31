'use client';

import { Button } from '@gredice/ui/Button';
import { Close } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { type ReactNode, useState } from 'react';

export function EntityDetailsSheet({ children }: { children: ReactNode }) {
    // `null` until it is opened for the first time.
    const [open, setOpen] = useState<boolean | null>(null);
    return (
        <Modal
            title="Detalji zapisa"
            trigger={
                <Button variant="outlined" className="min-h-11">
                    Detalji
                </Button>
            }
            // A form in here can still be waiting for the answer to its save.
            keepMounted={open !== null}
            open={open === true}
            onOpenChange={setOpen}
            hideClose
            className="md:left-auto md:right-0 md:top-0 md:flex md:h-dvh md:max-h-dvh md:w-96 md:translate-x-0 md:translate-y-0 md:flex-col md:rounded-none md:p-4"
        >
            <div className="sticky top-0 z-10 mb-3 flex shrink-0 items-center justify-between border-b bg-background pb-2">
                <h2 className="font-semibold">Detalji zapisa</h2>
                <Button
                    variant="plain"
                    className="size-11"
                    aria-label="Zatvori detalje"
                    onClick={() => setOpen(false)}
                >
                    <Close className="size-5" />
                </Button>
            </div>
            <div className="min-h-0 md:flex-1">{children}</div>
        </Modal>
    );
}
