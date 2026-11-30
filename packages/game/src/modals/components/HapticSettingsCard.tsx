import { useState } from 'react';
import { useIsLocalHudPreview } from '../../localPreview';
import { GameCheckbox } from '../../shared-ui/game-pieces/GameCheckbox';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import {
    canVibrate,
    isHapticDisabled,
    setHapticDisabled,
} from '../../utils/haptics';

export function HapticSettingsCard() {
    const isLocalHudPreview = useIsLocalHudPreview();
    const [disabled, setDisabled] = useState(() =>
        isHapticDisabled(isLocalHudPreview),
    );

    if (!canVibrate()) {
        return null;
    }

    const handleChange = (checked: boolean | 'indeterminate') => {
        const enabled = checked === true;
        setHapticDisabled(!enabled, isLocalHudPreview);
        setDisabled(!enabled);
    };

    return (
        <GameSettingsCard>
            <GameCheckbox
                label="Vibracija"
                checked={!disabled}
                onCheckedChange={handleChange}
            />
        </GameSettingsCard>
    );
}
