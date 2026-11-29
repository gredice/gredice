import { Button } from '@gredice/ui/Button';
import { GameLeafIcon } from '@gredice/ui/GameIcons';
import { Check } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { useState } from 'react';
import { useAutumnActivity } from '../hooks/useAutumnActivity';
import { useAutumnActivityAction } from '../hooks/useAutumnActivityAction';
import { GameModal } from '../shared-ui/game-modal';
import {
    GameCandyButton,
    GameMedallionButton,
    gameSocketClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { useBackpackOpenParam, useBackpackTabParam } from '../useUrlState';
import { AutumnActivityMotifIcon } from './AutumnActivityMotifIcon';
import { AutumnActivityReward } from './AutumnActivityReward';
import railStyles from './HudRail.module.css';

export function AutumnActivityHud() {
    const [open, setOpen] = useState(false);
    const activity = useAutumnActivity();
    const action = useAutumnActivityAction(activity);
    const [, setInventoryOpen] = useBackpackOpenParam();
    const [, setInventoryTab] = useBackpackTabParam();
    const campaign = activity.data?.campaign;
    const progress = activity.data?.progress;
    const pending = action.isPending || Boolean(action.recovery?.uncertain);
    if (
        !activity.context.eligible ||
        (activity.data && !campaign && !action.recovery?.command)
    )
        return null;
    return (
        <GameModal
            open={open}
            onOpenChange={(next) => {
                setOpen(next);
                if (next) void activity.refetch();
            }}
            title="Jesenski album"
            className={railStyles.panel}
            hudLayer
            trigger={
                <GameMedallionButton
                    active={open}
                    icon={<GameLeafIcon />}
                    label="Jesenski album"
                    medallionClassName="md:size-14"
                    size="md"
                    tone="sunflower"
                />
            }
        >
            <div
                className="min-w-0 space-y-4"
                aria-busy={activity.isFetching || action.isPending}
            >
                {activity.isPending && (
                    <p
                        role="status"
                        className="font-semibold text-muted-foreground"
                    >
                        Učitavanje jesenskog albuma…
                    </p>
                )}
                {activity.isError && (
                    <div role="alert" className="space-y-2">
                        <p>Jesenski album trenutačno nije moguće učitati.</p>
                        <GameCandyButton
                            tone="cream"
                            onClick={() => void activity.refetch()}
                        >
                            Pokušaj ponovno
                        </GameCandyButton>
                    </div>
                )}
                {campaign && (
                    <>
                        <h2 className="text-lg font-extrabold">
                            {campaign.name}
                        </h2>
                        <ul className="list-disc space-y-1 pl-5 text-sm">
                            {campaign.rules.map((rule) => (
                                <li key={rule}>{rule}</li>
                            ))}
                        </ul>
                        <p className="text-sm font-semibold text-muted-foreground">
                            Dobiveni ukrasi ostaju tvoji i nakon završetka
                            aktivnosti. Povrat i recikliranje ovih darova ne
                            donose suncokrete.
                        </p>
                        <AutumnActivityReward
                            reward={campaign.rewards.welcome}
                            title="Ukras dobrodošlice"
                            claimed={Boolean(progress?.welcomePurchaseId)}
                        />
                        <AutumnActivityReward
                            reward={campaign.rewards.completion}
                            title="Uspomena za cijeli album"
                            claimed={Boolean(progress?.completionPurchaseId)}
                        />
                        <p className="text-sm">
                            Razdoblje prikupljanja:{' '}
                            {new Date(campaign.startsAt).toLocaleString(
                                'hr-HR',
                            )}{' '}
                            –{' '}
                            {new Date(campaign.endsAt).toLocaleString('hr-HR')}
                        </p>
                        {!activity.data?.actionAvailable && (
                            <p
                                role="status"
                                className="text-sm text-muted-foreground"
                            >
                                {activity.data?.eventStatus === 'upcoming'
                                    ? 'Prikupljanje još nije počelo.'
                                    : activity.data?.eventStatus === 'ended'
                                      ? 'Prikupljanje je završilo. Tvoj album i dobiveni ukrasi ostaju spremljeni.'
                                      : 'Prikupljanje trenutačno nije dostupno. Pokušaj ponovno kasnije.'}
                            </p>
                        )}
                        <GameCandyButton
                            disabled={
                                !activity.data?.actionAvailable ||
                                pending ||
                                Boolean(progress?.welcomePurchaseId)
                            }
                            tone="sunflower"
                            onClick={() =>
                                void action.submit({ kind: 'claim-welcome' })
                            }
                        >
                            {progress?.welcomePurchaseId
                                ? 'Ukras dobrodošlice preuzet'
                                : 'Preuzmi ukras dobrodošlice'}
                        </GameCandyButton>
                        <p
                            role="status"
                            aria-live="polite"
                            className="font-extrabold"
                        >
                            {progress?.completed
                                ? 'Svih šest motiva je spremljeno. Uspomena je u tvojim paketima.'
                                : `Prikupljeno ${progress?.discoveredMotifIds.length ?? 0} od ${campaign.motifs.length} motiva`}
                        </p>
                        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                            {campaign.motifs.map((motif, index) => {
                                const collected =
                                    progress?.discoveredMotifIds.includes(
                                        motif.id,
                                    );
                                return (
                                    <Button
                                        key={motif.id}
                                        variant="plain"
                                        disabled={
                                            collected ||
                                            pending ||
                                            !activity.data?.actionAvailable
                                        }
                                        onClick={() =>
                                            void action.submit({
                                                kind: 'discover',
                                                motifId: motif.id,
                                            })
                                        }
                                        className={cx(
                                            gameSocketClassName,
                                            'h-auto min-h-28 gap-1.5 p-3 whitespace-normal',
                                        )}
                                        data-active={
                                            collected ? 'true' : undefined
                                        }
                                    >
                                        <span
                                            aria-hidden
                                            className="flex items-center gap-2 text-amber-700 dark:text-amber-300"
                                        >
                                            <span>{index + 1}</span>
                                            {collected ? (
                                                <Check className="size-6" />
                                            ) : (
                                                <AutumnActivityMotifIcon
                                                    kind={motif.kind}
                                                />
                                            )}
                                        </span>
                                        <span className="font-bold">
                                            {motif.name}
                                        </span>
                                        <span className="text-xs font-semibold text-muted-foreground">
                                            {collected
                                                ? 'Spremljeno'
                                                : 'Prikupi motiv'}
                                        </span>
                                    </Button>
                                );
                            })}
                        </div>
                        {!activity.data?.actionAvailable && (
                            <GameCandyButton
                                tone="cream"
                                onClick={() => void activity.refetch()}
                            >
                                Osvježi album
                            </GameCandyButton>
                        )}
                        {(progress?.welcomePurchaseId ||
                            progress?.completionPurchaseId) && (
                            <GameCandyButton
                                tone="cream"
                                onClick={() => {
                                    setOpen(false);
                                    void setInventoryTab('gardenPacks');
                                    void setInventoryOpen(true);
                                }}
                            >
                                Otvori moje pakete
                            </GameCandyButton>
                        )}
                    </>
                )}
                {action.recovery?.error && (
                    <div role="alert" className="space-y-2">
                        <p>{action.recovery.error}</p>
                        {action.recovery.uncertain && (
                            <GameCandyButton
                                tone="cream"
                                disabled={action.isPending}
                                onClick={() => void action.submit()}
                            >
                                Provjeri isti zahtjev
                            </GameCandyButton>
                        )}
                    </div>
                )}
                {action.isPending && <p role="status">Spremanje aktivnosti…</p>}
            </div>
        </GameModal>
    );
}
