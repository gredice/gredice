import { cx } from '@gredice/ui/utils';
import { useState } from 'react';
import regionStyles from '../../../packages/game/src/GameHud.module.css';
import { HudListItemPresence } from '../../../packages/game/src/hud/components/HudListItemPresence';
import {
    GameBump,
    GameCount,
    GamePresence,
    gamePopEachClassName,
} from '../../../packages/game/src/shared-ui/game-motion';
import { GameBadge } from '../../../packages/game/src/shared-ui/game-pieces/GamePieces';

const pieceClassName = 'relative size-11 rounded-full bg-amber-300';

/**
 * A HUD region as `GameHud` builds one: its pieces wait until the garden
 * shows ("Prikaži vrt"), then pop in one after another. "Košara" adds and
 * removes a piece later, the way the basket medallion comes and goes.
 */
export function GameMotionRegionFixture() {
    const [revealed, setRevealed] = useState(false);
    const [settled, setSettled] = useState(false);
    const [basket, setBasket] = useState(false);

    return (
        <div className="flex gap-8 p-8">
            <div className="flex flex-col items-start gap-2">
                <button onClick={() => setRevealed(true)} type="button">
                    Prikaži vrt
                </button>
                <button onClick={() => setSettled(true)} type="button">
                    Smiri
                </button>
                <button
                    onClick={() => setBasket((current) => !current)}
                    type="button"
                >
                    Košara
                </button>
            </div>
            <div
                className={cx(
                    'flex flex-col items-start gap-3',
                    regionStyles.region,
                    gamePopEachClassName,
                )}
                data-hud-revealed={revealed ? 'true' : 'false'}
                data-hud-settled={settled ? 'true' : 'false'}
                data-testid="region"
            >
                <div className={pieceClassName} data-piece="tasks" />
                <div className={pieceClassName} data-piece="inbox">
                    <GameBadge>{3}</GameBadge>
                </div>
                <HudListItemPresence visible={basket}>
                    <div className={pieceClassName} data-piece="basket" />
                </HudListItemPresence>
                <div className={pieceClassName} data-piece="backpack" />
            </div>
        </div>
    );
}

const numberFormat = new Intl.NumberFormat('hr-HR');

/**
 * A piece that comes and goes, a balance that rolls and a medallion that
 * swells when the balance grows.
 */
export function GameMotionPiecesFixture() {
    const [visible, setVisible] = useState(true);
    const [balance, setBalance] = useState(2480);

    return (
        <div className="flex flex-col items-start gap-4 p-8">
            <button
                onClick={() => setVisible((current) => !current)}
                type="button"
            >
                Prikaži ili sakrij
            </button>
            <div className="size-11">
                <GamePresence data-testid="presence" visible={visible}>
                    <div className={pieceClassName} />
                </GamePresence>
            </div>
            <button
                onClick={() => setBalance((current) => current + 125)}
                type="button"
            >
                Dodaj
            </button>
            <button
                onClick={() => setBalance((current) => current - 800)}
                type="button"
            >
                Potroši
            </button>
            <span className="text-lg font-extrabold tabular-nums">
                <GameCount
                    data-testid="balance"
                    value={numberFormat.format(balance)}
                />
            </span>
            <GameBump data-testid="bump" trigger={balance} when="increase">
                <span className={pieceClassName} />
            </GameBump>
        </div>
    );
}
