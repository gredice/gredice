'use client';

import { GameIdeaIcon } from '@gredice/ui/GameIcons';
import { useState } from 'react';
import { AudioHud } from '../hud/AudioHud';
import { CameraHud } from '../hud/CameraHud';
import { ControlsTooltipHud } from '../hud/ControlsTooltipHud';
import { HudControlButton } from '../hud/components/HudControlButton';
import { WhatsNewWidget } from '../hud/WhatsNewWidget';

export function OutletGardenSceneControlsHud() {
    const [whatsNewOpenRequestId, setWhatsNewOpenRequestId] = useState(0);

    return (
        <>
            <div
                className="pointer-events-none absolute bottom-[var(--game-safe-area-bottom,0px)] left-[var(--game-safe-area-left,0px)] z-10 flex items-center gap-2.5 p-3 md:p-4 xl:p-5"
                data-outlet-garden-scene-controls
            >
                <CameraHud />
                <AudioHud />
                <ControlsTooltipHud mode="view" offsetForItemsHud={false} />
                <HudControlButton
                    icon={<GameIdeaIcon />}
                    label="Što je novo"
                    onClick={() =>
                        setWhatsNewOpenRequestId((current) => current + 1)
                    }
                />
            </div>

            <WhatsNewWidget enabled openRequestId={whatsNewOpenRequestId} />
        </>
    );
}
