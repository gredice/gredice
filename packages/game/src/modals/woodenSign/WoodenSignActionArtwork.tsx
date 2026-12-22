import Image from 'next/image';
import { blockOptionsArtSrc } from '../../blockOptions/blockOptionsArtwork';
import { useOptionalGameState } from '../../useGameState';

/** The cross or checkmark on one of the sign's two round buttons. */
export function WoodenSignActionArtwork({
    art,
    className,
}: {
    art: 'cancel' | 'confirm';
    className?: string;
}) {
    const appBaseUrl = useOptionalGameState((state) => state.appBaseUrl, '');
    return (
        <Image
            alt=""
            className={className}
            draggable={false}
            height={44}
            loading="eager"
            src={appBaseUrl + blockOptionsArtSrc[art]}
            unoptimized
            width={44}
        />
    );
}
