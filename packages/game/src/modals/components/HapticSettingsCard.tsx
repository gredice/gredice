import { useId, useState } from 'react';
import { useIsLocalHudPreview } from '../../localPreview';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import { GameSettingsRow } from '../../shared-ui/game-pieces/GameSettingsRow';
import { GameToggle } from '../../shared-ui/game-pieces/GameToggle';
import {
    canVibrate,
    isHapticDisabled,
    setHapticDisabled,
} from '../../utils/haptics';

export function HapticSettingsCard() {
    const labelId = useId();
    const isLocalHudPreview = useIsLocalHudPreview();
    const [disabled, setDisabled] = useState(() =>
        isHapticDisabled(isLocalHudPreview),
    );

    if (!canVibrate()) {
        return null;
    }

    const handleChange = (enabled: boolean) => {
        setHapticDisabled(!enabled, isLocalHudPreview);
        setDisabled(!enabled);
    };

    return (
        <GameSettingsCard>
            <GameSettingsRow label="Vibracija" labelId={labelId}>
                <GameToggle
                    aria-labelledby={labelId}
                    checked={!disabled}
                    onCheckedChange={handleChange}
                />
            </GameSettingsRow>
        </GameSettingsCard>
    );
}
