import { Button } from '@gredice/ui/Button';
import { type Ref, useId } from 'react';
import { useGameState } from '../../useGameState';
import type { AdventCalendarScreenProps } from './AdventCalendarScreen';
import { AdventLegalLinks } from './AdventLegalLinks';
import { formatAdventOpening } from './adventOpeningTime';
import styles from './WinterAdventCalendar.module.css';
import { WinterAdventDay } from './WinterAdventDay';
import { WinterAdventScene } from './WinterAdventScene';
import { getWinterAdventLighting } from './winterAdventLighting';

export function WinterAdventCalendar({
    actions,
    calendar,
    focusDay,
    focusRef,
    futureDay,
    isOpening,
    onDayClick,
    openError,
    recoveryId,
    refresh,
    retryDay,
    retryOpen,
    rewardStatusMessage,
    simulated,
}: AdventCalendarScreenProps & {
    focusRef: Ref<HTMLButtonElement>;
    recoveryId: string;
    rewardStatusMessage: string;
}) {
    const detailsId = useId();
    const timeOfDay = useGameState((state) => state.timeOfDay);
    const lighting = getWinterAdventLighting(timeOfDay);
    const { campaign } = calendar;
    const days = [...calendar.days].sort((a, b) => a.day - b.day);
    const today = days.find((day) => day.day === campaign.today);
    const future = days.find(
        (day) => day.day === futureDay && day.status === 'future',
    );
    const nextOpening = campaign.nextOpensAt
        ? formatAdventOpening(campaign.nextOpensAt, campaign.timeZone)
        : null;
    const message =
        campaign.status === 'upcoming'
            ? `Kalendar se otvara ${formatAdventOpening(campaign.startsAt, campaign.timeZone)}.`
            : campaign.status === 'closed'
              ? 'Darivanje je završilo. Svoje poklone možeš vidjeti u otvorenim poljima.'
              : today?.status === 'opened'
                ? simulated
                    ? 'Današnja ogledna nagrada je otvorena.'
                    : 'Današnja nagrada je spremljena.'
                : today
                  ? `Današnje iznenađenje skriva se iza ${today.day}. polja.`
                  : 'Pronađi spremljene poklone u otvorenim poljima.';

    return (
        <section
            aria-label="Zimski vrt"
            className={styles.calendar}
            data-advent-calendar-redesign=""
            data-advent-light={lighting.phase}
            style={{ ...lighting.style, color: 'var(--winter-panel-ink)' }}
        >
            <div className={styles.bar}>
                <span className={styles.brand}>
                    {simulated
                        ? 'Advent u Gredicama · simulacija'
                        : 'Advent u Gredicama'}
                </span>
                <a className={styles.barLink} href={`#${detailsId}`}>
                    O kalendaru
                </a>
            </div>
            <WinterAdventScene lighting={lighting} message={message} />
            <div className={styles.body}>
                <fieldset aria-busy={isOpening} className={styles.board}>
                    <legend className="sr-only">
                        Dani adventskog kalendara
                    </legend>
                    {days.map((day) => {
                        const retry =
                            retryOpen && retryDay === day.day
                                ? retryOpen
                                : undefined;
                        return (
                            <WinterAdventDay
                                key={day.day}
                                id={retry ? recoveryId : undefined}
                                buttonRef={
                                    focusDay === day.day ? focusRef : undefined
                                }
                                day={day.day}
                                disabled={
                                    isOpening ||
                                    Boolean(
                                        refresh &&
                                            !retry &&
                                            day.status === 'available',
                                    )
                                }
                                isToday={day.day === campaign.today}
                                onClick={retry ?? (() => onDayClick(day))}
                                retry={Boolean(retry)}
                                status={day.status}
                            />
                        );
                    })}
                </fieldset>
                <div className={styles.feedback}>
                    <p role="status">
                        {isOpening
                            ? 'Provjeravam nagradu…'
                            : future
                              ? `Dan ${future.day} otvara se ${formatAdventOpening(future.opensAt, campaign.timeZone)}.`
                              : today?.status === 'opened' && nextOpening
                                ? `Sljedeće otvaranje: ${nextOpening}.`
                                : ''}
                    </p>
                    {openError && <p role="alert">{openError}</p>}
                    {refresh && !retryOpen && (
                        <>
                            <p role="alert">
                                Dostupnost nije moguće osvježiti.
                            </p>
                            <div>
                                <Button
                                    id={recoveryId}
                                    variant="outlined"
                                    onClick={refresh}
                                >
                                    Osvježi kalendar
                                </Button>
                            </div>
                        </>
                    )}
                </div>
                <section
                    id={detailsId}
                    tabIndex={-1}
                    className={styles.details}
                >
                    <h3>O kalendaru</h3>
                    <p>{rewardStatusMessage}</p>
                    <AdventLegalLinks
                        privacyUrl={campaign.privacyUrl}
                        rulesUrl={campaign.rulesUrl}
                    />
                    {actions && (
                        <div className={styles.detailsActions}>{actions}</div>
                    )}
                </section>
            </div>
        </section>
    );
}
