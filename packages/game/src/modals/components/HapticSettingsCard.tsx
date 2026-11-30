import { Card, CardContent } from '@gredice/ui/Card';
import { Checkbox } from '@gredice/ui/Checkbox';
import { useState } from 'react';
import { useIsLocalHudPreview } from '../../localPreview';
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

    const handleChange = (checked: boolean) => {
        setHapticDisabled(!checked, isLocalHudPreview);
        setDisabled(!checked);
    };

    return (
        <Card>
            <CardContent noHeader>
                <Checkbox
                    label="Vibracija"
                    checked={!disabled}
                    onCheckedChange={handleChange}
                />
            </CardContent>
        </Card>
    );
}
