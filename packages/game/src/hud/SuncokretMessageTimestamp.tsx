import { gameTagClassName } from '../shared-ui/game-pieces/GamePieces';

export function SuncokretMessageTimestamp({ timestamp }: { timestamp: Date }) {
    return (
        <div className="mb-4 flex justify-center">
            <time
                className={gameTagClassName}
                dateTime={timestamp.toISOString()}
            >
                {timestamp.toLocaleString('hr-HR', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                })}
            </time>
        </div>
    );
}
