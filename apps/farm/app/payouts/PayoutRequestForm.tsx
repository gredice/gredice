'use client';

import { Button } from '@gredice/ui/Button';
import { ArrowUpRight, Send, Wallet } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { useState, useTransition } from 'react';
import type { requestPayoutAction } from '../(actions)/payoutActions';
import { formatPayout } from './formatPayout';

export function PayoutRequestForm({
    farmId,
    farmName,
    availableBalance,
    totalPending,
    currency,
    requestAction,
}: {
    farmId: number;
    farmName: string;
    availableBalance: number;
    totalPending: number;
    currency: string;
    requestAction: typeof requestPayoutAction;
}) {
    const [note, setNote] = useState('');
    const [isPending, startTransition] = useTransition();
    const [error, setError] = useState(false);
    const [receipt, setReceipt] = useState<{
        id: number;
        amount: string;
    } | null>(null);
    const [open, setOpen] = useState(false);
    const amount = formatPayout(availableBalance, currency);

    return (
        <section className="space-y-5 rounded-2xl bg-[#31553b] p-5 text-white shadow-xs">
            <div className="space-y-2">
                <h2 className="flex items-center gap-2 text-sm">
                    <Wallet className="size-5" />
                    Raspoloživo za isplatu
                </h2>
                <p className="text-4xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere]">
                    {amount}
                </p>
            </div>
            {receipt ? (
                <div role="status" className="space-y-2 text-sm">
                    <p className="break-words">
                        Zahtjev poslan · {farmName} · {receipt.amount}
                    </p>
                    <p>Čeka odobrenje administratora.</p>
                    <a
                        className="inline-flex min-h-11 items-center underline underline-offset-4"
                        href={`#isplata-${receipt.id}`}
                    >
                        Prikaži zahtjev u povijesti
                    </a>
                </div>
            ) : availableBalance > 0 ? (
                <Modal
                    open={open}
                    onOpenChange={setOpen}
                    dismissible={!isPending}
                    title="Zahtjev za isplatu"
                    trigger={
                        <Button
                            size="lg"
                            className="w-full rounded-xl bg-white text-[#234630] hover:bg-stone-100"
                            startDecorator={<ArrowUpRight className="size-4" />}
                            variant="plain"
                        >
                            Zatraži isplatu
                        </Button>
                    }
                >
                    <form
                        className="space-y-4"
                        aria-busy={isPending}
                        onSubmit={(event) => {
                            event.preventDefault();
                            if (isPending || availableBalance <= 0) return;
                            setError(false);
                            startTransition(async () => {
                                try {
                                    const id = await requestAction(
                                        farmId,
                                        availableBalance,
                                        currency,
                                        note.trim() || undefined,
                                    );
                                    setReceipt({ id, amount });
                                    setOpen(false);
                                    setNote('');
                                } catch {
                                    setError(true);
                                }
                            });
                        }}
                    >
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="farm-dialog-title">
                                Zahtjev za isplatu
                            </h2>
                            <Button
                                className="min-h-11 rounded-xl md:hidden"
                                type="button"
                                variant="plain"
                                disabled={isPending}
                                onClick={() => setOpen(false)}
                            >
                                Odustani
                            </Button>
                        </div>
                        <dl className="farm-list text-sm">
                            <div className="flex justify-between gap-4 p-3">
                                <dt>Farma</dt>
                                <dd className="min-w-0 text-right font-semibold [overflow-wrap:anywhere]">
                                    {farmName}
                                </dd>
                            </div>
                            <div className="flex flex-wrap justify-between gap-2 bg-muted/40 p-3 font-semibold">
                                <dt>Cijeli raspoloživi iznos</dt>
                                <dd>{amount}</dd>
                            </div>
                        </dl>
                        <label className="block space-y-2 text-sm font-medium">
                            <span>Napomena po želji</span>
                            <textarea
                                className="farm-field block font-normal"
                                placeholder="Dodaj napomenu administratoru…"
                                rows={3}
                                disabled={isPending}
                                value={note}
                                onChange={(event) =>
                                    setNote(event.target.value)
                                }
                                maxLength={500}
                            />
                        </label>
                        <p className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900 dark:bg-blue-950/50 dark:text-blue-100">
                            Zahtjev nakon slanja čeka odobrenje administratora.
                        </p>
                        {error && (
                            <p
                                role="alert"
                                className="text-sm text-red-700 dark:text-red-300"
                            >
                                Slanje nije potvrđeno. Provjeri stanje i
                                povijest prije ponovnog slanja.
                            </p>
                        )}
                        <Button
                            size="lg"
                            className="w-full rounded-xl"
                            type="submit"
                            disabled={isPending || availableBalance <= 0}
                            loading={isPending}
                            startDecorator={<Send className="size-4" />}
                        >
                            Zatraži {amount}
                        </Button>
                    </form>
                </Modal>
            ) : (
                <p className="text-sm">
                    {totalPending > 0
                        ? 'Zahtjev je u obradi.'
                        : 'Nema raspoloživog iznosa.'}
                </p>
            )}
        </section>
    );
}
