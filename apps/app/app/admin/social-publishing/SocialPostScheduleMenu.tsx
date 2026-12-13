import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { Input } from '@gredice/ui/Input';
import { CalendarDays, Disabled, MoreHorizontal } from '@gredice/ui/icons';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@gredice/ui/Menu';
import { Modal } from '@gredice/ui/Modal';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { type FormEvent, useState, useTransition } from 'react';
import type { changeSocialPostScheduleAction } from '../../(actions)/socialPublishActions';
import { futureSchedule, localTime } from './composerModel';
import type { PublishingPost } from './publishingModel';

export function SocialPostScheduleMenu({
    post,
    changeSchedule,
}: {
    post: PublishingPost;
    changeSchedule: typeof changeSocialPostScheduleAction;
}) {
    const [dialog, setDialog] = useState<'schedule' | 'cancel'>();
    const [error, setError] = useState('');
    const [pending, startSaving] = useTransition();

    function close() {
        setDialog(undefined);
        setError('');
    }

    function save(scheduledAt: string | null) {
        if (pending) return;
        setError('');
        startSaving(async () => {
            try {
                const result = await changeSchedule({
                    id: post.id,
                    scheduledAt,
                });
                if (result.ok) close();
                else setError(result.message);
            } catch {
                setError(
                    'Promjena nije potvrđena. Osvježi stranicu i provjeri status objave.',
                );
            }
        });
    }

    function reschedule(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const value = String(
            new FormData(event.currentTarget).get('scheduledAt'),
        );
        const scheduledAt = futureSchedule(value);
        if (!scheduledAt) {
            setError('Odaberi valjano vrijeme u budućnosti.');
            return;
        }
        save(scheduledAt);
    }

    const message = error && (
        <p
            role="alert"
            className="w-full text-sm text-red-700 dark:text-red-300"
        >
            {error}
        </p>
    );
    return (
        <>
            <DropdownMenu
                onOpenChange={(open) => {
                    if (open) setError('');
                }}
            >
                <DropdownMenuTrigger asChild disabled={pending}>
                    <IconButton
                        title="Opcije objave"
                        type="button"
                        size="sm"
                        loading={pending}
                    >
                        <MoreHorizontal aria-hidden className="size-4" />
                    </IconButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuItem
                        className="gap-2"
                        onSelect={() => setDialog('schedule')}
                    >
                        <CalendarDays aria-hidden className="size-4" />
                        Promijeni vrijeme
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        className="gap-2 text-red-700 dark:text-red-300"
                        onSelect={() => setDialog('cancel')}
                    >
                        <Disabled aria-hidden className="size-4" />
                        Otkaži objavu
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            {dialog === 'cancel' && (
                <ModalConfirm
                    open
                    title="Otkaži objavu"
                    header="Otkazati objavu?"
                    confirmLabel="Otkaži objavu"
                    onOpenChange={close}
                    onConfirm={() => save(null)}
                    className="ph-no-capture"
                >
                    {`Objava za ${post.destination} neće biti poslana.`}
                </ModalConfirm>
            )}
            {dialog === 'schedule' ? (
                <Modal
                    open
                    title="Promijeni vrijeme"
                    onOpenChange={close}
                    dismissible={!pending}
                    className="ph-no-capture max-w-sm"
                >
                    <form className="space-y-4" onSubmit={reschedule}>
                        <h2 className="text-lg font-semibold">
                            Promijeni vrijeme
                        </h2>
                        <Input
                            name="scheduledAt"
                            type="datetime-local"
                            label="Zakazano vrijeme (lokalno)"
                            className="dark:scheme-dark"
                            defaultValue={
                                post.status === 'scheduled'
                                    ? localTime(post.time)
                                    : ''
                            }
                            required
                            fullWidth
                            disabled={pending}
                        />
                        {message}
                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="plain"
                                disabled={pending}
                                onClick={close}
                            >
                                Odustani
                            </Button>
                            <Button
                                type="submit"
                                color="brand"
                                loading={pending}
                            >
                                Spremi
                            </Button>
                        </div>
                    </form>
                </Modal>
            ) : (
                message
            )}
        </>
    );
}
