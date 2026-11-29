'use client';

import { sunflowerMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import Image from 'next/image';
import { useCurrentGarden } from '../../../hooks/useCurrentGarden';
import { GameCandyButton } from '../../../shared-ui/game-pieces/GamePieces';
import { useSuncokretChat } from '../../SuncokretChatProvider';
import { suncokretContextConversationLabel } from '../../suncokretChatContext';

/**
 * A sunflower candy button at the bottom of a weather panel. It opens the
 * Suncokret chat in the weather context, which offers the matching weather
 * suggestions. Hidden where no chat is available.
 */
export function WeatherSuncokretButton({
    label,
    view,
}: {
    label: string;
    view: 'current' | 'forecast';
}) {
    const chat = useSuncokretChat();
    const { data: currentGarden } = useCurrentGarden();

    if (!chat) {
        return null;
    }

    return (
        <GameCandyButton
            tone="sunflower"
            fullWidth
            className="whitespace-normal py-1 pl-1.5 text-[0.8125rem] leading-tight"
            aria-haspopup="dialog"
            startDecorator={
                <Image
                    src={sunflowerMascotArtwork}
                    alt=""
                    aria-hidden="true"
                    width={30}
                    height={30}
                    className="size-7 shrink-0 drop-shadow-[0_2px_2px_rgb(15_23_42/0.3)]"
                />
            }
            onClick={(event) =>
                chat.openChat(
                    {
                        conversationLabel: suncokretContextConversationLabel({
                            gardenName: currentGarden?.name,
                            uiContext: { surface: 'weather', view },
                        }),
                        gardenId: currentGarden?.id ?? null,
                        positionIndex: null,
                        raisedBedId: null,
                        uiContext: { surface: 'weather', view },
                    },
                    event.currentTarget,
                )
            }
        >
            {label}
        </GameCandyButton>
    );
}
