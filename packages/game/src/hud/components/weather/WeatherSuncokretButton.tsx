'use client';

import type { SuncokretUiContext } from '@gredice/js/ai';
import { useCurrentGarden } from '../../../hooks/useCurrentGarden';
import { SuncokretChatTrigger } from '../../SuncokretChatTrigger';
import { suncokretContextConversationLabel } from '../../suncokretChatContext';

/**
 * Suncokret's medallion in the header of a weather panel, as on the other
 * cards that offer his advice. It opens the chat in the weather context,
 * which offers the matching weather suggestions. Hidden where no chat is
 * available.
 */
export function WeatherSuncokretButton({
    label,
    view,
}: {
    label: string;
    view: 'current' | 'forecast';
}) {
    const { data: currentGarden } = useCurrentGarden();
    const uiContext: SuncokretUiContext = { surface: 'weather', view };

    return (
        <SuncokretChatTrigger
            title={label}
            target={{
                conversationLabel: suncokretContextConversationLabel({
                    gardenName: currentGarden?.name,
                    uiContext,
                }),
                gardenId: currentGarden?.id ?? null,
                positionIndex: null,
                raisedBedId: null,
                uiContext,
            }}
        />
    );
}
