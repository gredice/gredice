import { GameGiftIcon, GameSantaHatIcon } from '@gredice/ui/GameIcons';
import { cx } from '@gredice/ui/utils';
import type { CSSProperties, Ref } from 'react';
import { GameNotice } from '../../shared-ui/game-pieces/GameNotice';
import {
    GameCandyButton,
    GameMedallion,
    gameCardRuleClassName,
    gameToneClassName,
} from '../../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../../useGameState';
import { AdventCalendarHelp } from './AdventCalendarHelp';
import type { AdventCalendarScreenProps } from './AdventCalendarScreen';
import { AdventLegalLinks } from './AdventLegalLinks';
import { formatAdventOpening } from './adventOpeningTime';
import styles from './WinterAdventCalendar.module.css';
import { WinterAdventDay } from './WinterAdventDay';
import { WinterAdventScene } from './WinterAdventScene';
import { getWinterAdventLighting } from './winterAdventLighting';

/**
 * The advent calendar in the party-toy style of GAME_UI.md: a game card
 * with a winter scene, the progress towards the final gift and one door a
 * day, each a game piece that holds a wrapped gift.
 */
export function WinterAdventCalendar({
    actions,
    boardSettled = false,
    calendar,
    focusDay,
    focusRef,
    futureDay,
    graceMessage,
    isOpening,
    onDayClick,
    openError,
    openingDay,
    previousOpenedCount,
    recoveryId,
    refresh,
    retryDay,
    retryOpen,
    rewardStatusMessage,
    simulated,
}: AdventCalendarScreenProps & {
    focusRef: Ref<HTMLButtonElement>;
    graceMessage: string | null;
    recoveryId: string;
    rewardStatusMessage: string;
}) {
    const timeOfDay = useGameState((state) => state.timeOfDay);
    const lighting = getWinterAdventLighting(timeOfDay);
    const { campaign, finalReward, openedCount } = calendar;
    const days = [...calendar.days].sort((a, b) => a.day - b.day);
    const today = days.find((day) => day.day === campaign.today);
    const future = days.find(
        (day) => day.day === futureDay && day.status === 'future',
    );
    const dailyMessage =
        today?.status === 'opened'
            ? simulated
                ? 'Današnja ogledna nagrada je otvorena.'
                : 'Današnja nagrada je spremljena.'
            : today
              ? `Današnje iznenađenje skriva se iza ${today.day}. polja.`
              : 'Pronađi spremljene poklone u otvorenim poljima.';
    const message =
        campaign.status === 'upcoming'
            ? `Kalendar se otvara ${formatAdventOpening(campaign.startsAt, campaign.timeZone)}.`
            : campaign.status === 'closed'
              ? 'Darivanje je završilo. Svoje poklone možeš vidjeti u otvorenim poljima.'
              : (graceMessage ?? dailyMessage);
    const nextOpening =
        !graceMessage && today?.status === 'opened' && campaign.nextOpensAt
            ? formatAdventOpening(campaign.nextOpensAt, campaign.timeZone)
            : null;
    const status = isOpening
        ? 'Provjeravam nagradu…'
        : future
          ? `Dan ${future.day} otvara se ${formatAdventOpening(future.opensAt, campaign.timeZone)}.`
          : '';

    const total = Math.max(days.length, 1);
    // Back on the board, the fill grows on from where it stood before.
    const fillStyle: CSSProperties & {
        '--progress': string;
        '--progress-from'?: string;
    } = {
        '--progress': `${(openedCount / total) * 100}%`,
        '--progress-from':
            boardSettled && previousOpenedCount != null
                ? `${(previousOpenedCount / total) * 100}%`
                : undefined,
    };

    return (
        <section
            aria-label="Zimski vrt"
            className={styles.calendar}
            data-advent-calendar-redesign=""
            data-advent-board-settled={boardSettled || undefined}
            data-advent-light={lighting.phase}
            style={lighting.style}
        >
            <header className={styles.header}>
                <GameMedallion
                    className={styles.headerIcon}
                    size="lg"
                    tone="sunflower"
                >
                    <GameSantaHatIcon />
                </GameMedallion>
                <h2 className={styles.title}>
                    {simulated
                        ? 'Adventski kalendar · simulacija'
                        : 'Adventski kalendar'}
                </h2>
                <AdventCalendarHelp>
                    <p className="text-muted-foreground">
                        {rewardStatusMessage}
                    </p>
                    <p className="text-muted-foreground">
                        Svako polje možeš otvoriti do kraja sljedećeg dana.
                    </p>
                    <AdventLegalLinks
                        privacyUrl={campaign.privacyUrl}
                        rulesUrl={campaign.rulesUrl}
                    />
                </AdventCalendarHelp>
            </header>
            <WinterAdventScene
                lighting={lighting}
                message={message}
                nextOpening={nextOpening}
            />
            <div className={styles.progress}>
                <span aria-hidden="true" className={styles.progressCount}>
                    {openedCount} / {days.length}
                </span>
                <div
                    aria-label="Otvorena polja"
                    aria-valuemax={days.length}
                    aria-valuemin={0}
                    aria-valuenow={openedCount}
                    aria-valuetext={`${openedCount} od ${days.length}`}
                    className={cx(gameToneClassName, styles.progressBar)}
                    data-tone="grass"
                    role="progressbar"
                >
                    <span className={styles.progressFill} style={fillStyle} />
                </div>
                <GameMedallion
                    className={styles.progressGift}
                    data-advent-final-reward={finalReward.status}
                    size="sm"
                    tone="sunflower"
                >
                    <GameGiftIcon />
                </GameMedallion>
            </div>
            <fieldset aria-busy={isOpening} className={styles.board}>
                <legend className="sr-only">Dani adventskog kalendara</legend>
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
                            opening={openingDay === day.day}
                            returned={boardSettled && focusDay === day.day}
                            retry={Boolean(retry)}
                            status={day.status}
                        />
                    );
                })}
            </fieldset>
            <div className={styles.feedback}>
                <div className={styles.status} role="status">
                    {status && <GameNotice tone="water">{status}</GameNotice>}
                </div>
                {openError && (
                    <GameNotice role="alert" tone="ripe">
                        {openError}
                    </GameNotice>
                )}
                {refresh && !retryOpen && (
                    <GameNotice
                        action={
                            <GameCandyButton
                                id={recoveryId}
                                onClick={refresh}
                                size="sm"
                                tone="cream"
                            >
                                Osvježi kalendar
                            </GameCandyButton>
                        }
                        tone="ripe"
                    >
                        <span role="alert">
                            Dostupnost nije moguće osvježiti.
                        </span>
                    </GameNotice>
                )}
            </div>
            {actions && (
                <>
                    <div
                        className={cx(gameCardRuleClassName, styles.footerRule)}
                    />
                    <div className={styles.footer}>{actions}</div>
                </>
            )}
        </section>
    );
}
