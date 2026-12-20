import type { OperationData } from '@gredice/client';
import { formatPrice } from '@gredice/js/currency';
import {
    normalizeOperationRequestNote,
    operationRequestNoteMaxLength,
} from '@gredice/js/operations';
import { getHarvestOperationRemovalDisclaimer } from '@gredice/js/plants';
import { Check, LoaderSpinner } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { useId, useState } from 'react';
import { useLiveTime } from '../../../hooks/useLiveTime';
import { previewWriteNotice } from '../../../hooks/usePreviewWriteNotice';
import { useIsLocalHudPreview } from '../../../localPreview';
import { GameEventCalendar } from '../../../shared-ui/game-calendar/GameEventCalendar';
import { GameModal, type GameModalHelp } from '../../../shared-ui/game-modal';
import {
    gameMotionIndex,
    gamePopClassName,
} from '../../../shared-ui/game-motion';
import {
    GameCandyButton,
    GameMedallion,
    gameToneClassName,
} from '../../../shared-ui/game-pieces/GamePieces';
import { formatLocalDate } from '../RaisedBedPlantPicker';
import {
    isWateringOperation,
    RaisedBedWateringCalendar,
} from '../RaisedBedWateringCalendar';
import { OperationArtwork } from './OperationArtwork';
import { OperationScheduleCalendar } from './OperationScheduleCalendar';
import styles from './OperationScheduleModal.module.css';
import { RaisedBedDialogNotice } from './RaisedBedDialogNotice';

/** Characters left at which the note shows its counter. */
const requestNoteCounterThreshold = 100;

const slotFormatter = new Intl.DateTimeFormat('hr-HR', {
    day: 'numeric',
    month: 'long',
    weekday: 'long',
});

const scheduleHelp = {
    label: 'Kako zakazujem radnju?',
    content: (
        <>
            <p>
                Radnja će biti zakazana za dan koji odabereš u kalendaru:
                najranije sutra, najkasnije za tri mjeseca.
            </p>
            <p>
                Točke ispod dana označavaju obavljene i već zakazane radnje.
                Nakon potvrde radnja te čeka u košari.
            </p>
        </>
    ),
} satisfies GameModalHelp;

function parseLocalDateInput(value: string) {
    const [year, month, day] = value.split('-').map(Number);
    if (!year || !month || !day) {
        return null;
    }

    const date = new Date(year, month - 1, day);
    return Number.isNaN(date.getTime()) ? null : date;
}

export function OperationScheduleModal({
    defaultOpen = false,
    onClose,
    targetLabel,
    gardenId,
    initialScheduledDate,
    operation,
    onConfirm,
    positionIndex,
    raisedBedId,
    showHistory = true,
    trigger,
}: {
    defaultOpen?: boolean;
    onClose?: () => void;
    targetLabel?: string;
    gardenId: number;
    initialScheduledDate?: string;
    operation: OperationData;
    onConfirm: (date: Date, requestNote?: string) => Promise<void>;
    positionIndex?: number;
    raisedBedId?: number;
    showHistory?: boolean;
    trigger?: React.ReactElement;
}) {
    const requestNoteId = useId();
    const summaryId = useId();
    const [requestNote, setRequestNote] = useState('');
    const [open, setOpen] = useState(defaultOpen);
    const [isLoading, setIsLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const isLocalHudPreview = useIsLocalHudPreview();
    const [scheduledDateInput, setScheduledDateInput] = useState<string | null>(
        null,
    );

    const today = useLiveTime();
    const tomorrow = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() + 1,
    );
    const threeMonthsFromTomorrow = new Date(
        tomorrow.getFullYear(),
        tomorrow.getMonth() + 3,
        tomorrow.getDate(),
    );
    const parsedInitialScheduledDate = initialScheduledDate
        ? parseLocalDateInput(initialScheduledDate)
        : null;
    const operationDefaultDate =
        parsedInitialScheduledDate &&
        parsedInitialScheduledDate >= tomorrow &&
        parsedInitialScheduledDate <= threeMonthsFromTomorrow
            ? formatLocalDate(parsedInitialScheduledDate)
            : formatLocalDate(tomorrow);
    const selectedDateInput = scheduledDateInput ?? operationDefaultDate;
    const selectedDate = parseLocalDateInput(selectedDateInput);
    const isWatering = isWateringOperation(operation);
    const showWateringCalendar = raisedBedId != null && isWatering;
    const isHarvestOperation =
        operation.attributes.stage.information?.name === 'harvest';
    const harvestPlantRemovalDescription = isHarvestOperation
        ? getHarvestOperationRemovalDisclaimer(
              operation.actions?.removePlant,
              true,
          )
        : null;
    const price = operation.prices?.perOperation;
    const priceLabel = formatPrice(price);
    const slotLabel = selectedDate
        ? slotFormatter.format(selectedDate)
        : 'Odaberi dan u kalendaru';
    const requestNoteLeft = operationRequestNoteMaxLength - requestNote.length;

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const scheduledDate = new Date(selectedDateInput);
        if (Number.isNaN(scheduledDate.getTime())) {
            setErrorMessage('Odaberi datum radnje.');
            return;
        }
        if (isLocalHudPreview) {
            setErrorMessage(previewWriteNotice);
            return;
        }

        setErrorMessage(null);
        setIsLoading(true);
        try {
            await onConfirm(
                scheduledDate,
                normalizeOperationRequestNote(requestNote),
            );
            setRequestNote('');
            setOpen(false);
            onClose?.();
        } catch {
            setErrorMessage('Zakazivanje nije uspjelo. Pokušaj ponovno.');
        } finally {
            setIsLoading(false);
        }
    }

    const handleDateSelect = (date: Date) => {
        setScheduledDateInput(formatLocalDate(date));
    };

    return (
        <GameModal
            trigger={trigger}
            title={`Zakaži radnju: ${operation.information.label}`}
            help={scheduleHelp}
            open={open}
            onOpenChange={(nextOpen) => {
                setOpen(nextOpen);
                if (!nextOpen) {
                    setErrorMessage(null);
                    setScheduledDateInput(null);
                    setRequestNote('');
                    onClose?.();
                }
            }}
        >
            <form
                className={styles.form}
                data-operation-schedule=""
                onSubmit={handleSubmit}
            >
                <header className={styles.header}>
                    <GameMedallion
                        size="lg"
                        tone={isWatering ? 'water' : 'grass'}
                    >
                        {/* The artwork lands in its medallion just after
                            the dialog has grown out. */}
                        <span
                            className={cx('grid', gamePopClassName)}
                            style={gameMotionIndex(2)}
                        >
                            <OperationArtwork operation={operation} size={44} />
                        </span>
                    </GameMedallion>
                    <div className={styles.heading}>
                        <p className={styles.eyebrow}>Zakazivanje radnje</p>
                        <h2 className={styles.title}>
                            {operation.information.label}
                        </h2>
                        {targetLabel ? (
                            <p className={styles.target}>{targetLabel}</p>
                        ) : null}
                    </div>
                </header>
                {operation.information.shortDescription ? (
                    <p className={styles.description}>
                        {operation.information.shortDescription}
                    </p>
                ) : null}
                {harvestPlantRemovalDescription ? (
                    <p
                        className={cx(gameToneClassName, styles.notice)}
                        data-tone="sunflower"
                    >
                        {harvestPlantRemovalDescription}
                    </p>
                ) : null}
                {open && showWateringCalendar ? (
                    <RaisedBedWateringCalendar
                        gardenId={gardenId}
                        maxSelectableDate={threeMonthsFromTomorrow}
                        minSelectableDate={tomorrow}
                        onDateSelect={handleDateSelect}
                        previewDate={selectedDate}
                        previewOperation={operation}
                        raisedBedId={raisedBedId}
                        referenceDate={today}
                        selectedDate={selectedDate}
                        visibleFrom={tomorrow}
                        visibleTo={threeMonthsFromTomorrow}
                    />
                ) : null}
                {open && !showWateringCalendar && showHistory ? (
                    <OperationScheduleCalendar
                        gardenId={gardenId}
                        maxSelectableDate={threeMonthsFromTomorrow}
                        minSelectableDate={tomorrow}
                        onDateSelect={handleDateSelect}
                        operation={operation}
                        positionIndex={positionIndex}
                        previewDate={selectedDate}
                        raisedBedId={raisedBedId}
                        referenceDate={today}
                        selectedDate={selectedDate}
                        visibleFrom={tomorrow}
                        visibleTo={threeMonthsFromTomorrow}
                    />
                ) : null}
                {open && !showWateringCalendar && !showHistory ? (
                    <GameEventCalendar
                        emptyLabel={null}
                        entries={[]}
                        legend={{}}
                        maxSelectableDate={threeMonthsFromTomorrow}
                        minSelectableDate={tomorrow}
                        onDateSelect={handleDateSelect}
                        referenceDate={today}
                        selectedDate={selectedDate}
                        visibleFrom={tomorrow}
                        visibleTo={threeMonthsFromTomorrow}
                    />
                ) : null}
                <div className={styles.note}>
                    <label className={styles.noteLabel} htmlFor={requestNoteId}>
                        Napomena za vrtlara{' '}
                        <span className={styles.noteOptional}>
                            (neobavezno)
                        </span>
                    </label>
                    <div className={styles.noteField}>
                        <textarea
                            id={requestNoteId}
                            name="requestNote"
                            value={requestNote}
                            onChange={(event) =>
                                setRequestNote(event.target.value)
                            }
                            maxLength={operationRequestNoteMaxLength}
                            rows={2}
                            disabled={isLoading}
                            placeholder="Što želiš da vrtlar zna prije radnje?"
                            className={styles.noteInput}
                        />
                        {requestNoteLeft <= requestNoteCounterThreshold ? (
                            <span
                                className={styles.noteCounter}
                                data-full={
                                    requestNoteLeft === 0 ? 'true' : undefined
                                }
                            >
                                {`${requestNote.length}/${operationRequestNoteMaxLength}`}
                            </span>
                        ) : null}
                    </div>
                </div>
                {errorMessage ? (
                    <RaisedBedDialogNotice key={errorMessage}>
                        <p
                            role="alert"
                            className={cx(gameToneClassName, styles.notice)}
                            data-tone="ripe"
                        >
                            {errorMessage}
                        </p>
                    </RaisedBedDialogNotice>
                ) : null}
                <div className={styles.footer}>
                    <p className={styles.slot} data-operation-schedule-slot="">
                        <span className={styles.slotLabel}>Termin</span>
                        <span className={styles.slotDate}>{slotLabel}</span>
                    </p>
                    <div className={styles.actions}>
                        <GameCandyButton
                            tone="cream"
                            onClick={() => {
                                setOpen(false);
                                setErrorMessage(null);
                                setRequestNote('');
                                onClose?.();
                            }}
                            disabled={isLoading}
                        >
                            Odustani
                        </GameCandyButton>
                        <GameCandyButton
                            type="submit"
                            aria-busy={isLoading || undefined}
                            aria-describedby={summaryId}
                            className={styles.confirm}
                            disabled={isLoading}
                            startDecorator={
                                isLoading ? (
                                    <LoaderSpinner
                                        aria-hidden
                                        className="size-5 shrink-0 animate-spin"
                                    />
                                ) : (
                                    <Check
                                        aria-hidden
                                        className="size-5 shrink-0"
                                        strokeWidth={3}
                                    />
                                )
                            }
                            endDecorator={
                                typeof price === 'number' ? (
                                    <span
                                        aria-hidden
                                        className={styles.price}
                                        data-operation-schedule-price=""
                                    >
                                        {priceLabel}
                                    </span>
                                ) : undefined
                            }
                        >
                            Potvrdi
                        </GameCandyButton>
                    </div>
                    {/* The date and price the confirm button commits to. */}
                    <span className="sr-only" id={summaryId}>
                        {`Termin: ${slotLabel}. Cijena: ${priceLabel}.`}
                    </span>
                </div>
            </form>
        </GameModal>
    );
}
