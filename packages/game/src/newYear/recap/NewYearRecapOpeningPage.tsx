import Image from 'next/image';
import type { RefObject } from 'react';
import { gameRiseInClassName } from '../../shared-ui/game-motion';
import { GameNotice } from '../../shared-ui/game-pieces/GameNotice';
import hero from './assets/new-year-hero.webp';
import { NewYearRecapSky } from './NewYearRecapSky';
import {
    type NewYearRecapContent,
    newYearRecapOpeningTitle,
} from './newYearRecapContent';
import { newYearRecapPalette } from './newYearRecapPalette';

export function NewYearRecapOpeningPage({
    failed,
    headingRef,
    opening,
}: {
    failed: boolean;
    headingRef: RefObject<HTMLHeadingElement | null>;
    /** `null` while the recap loads or when it could not. */
    opening: NewYearRecapContent['opening'] | null;
}) {
    return (
        <>
            <NewYearRecapSky>
                {/* The box is larger than the space for it, by the empty sky
                    around the garden and its fireworks in the picture. */}
                <div className="relative min-h-40 flex-1">
                    <Image
                        alt="Zimski vrt s gredicama i snijegom pod vatrometom"
                        className="absolute top-[-10.5%] left-[-41.5%] h-[124%] w-[183%] max-w-none object-contain"
                        draggable={false}
                        height={1024}
                        loading="eager"
                        src={hero}
                        unoptimized
                        width={1536}
                    />
                </div>
                <div className="relative flex flex-col gap-2 px-5 pt-1 pb-6 text-center">
                    <h2
                        className="text-[1.75rem] leading-tight font-extrabold text-balance outline-none md:text-4xl"
                        ref={headingRef}
                        tabIndex={-1}
                    >
                        {opening?.title ?? newYearRecapOpeningTitle}
                    </h2>
                    {opening ? (
                        <div className={gameRiseInClassName}>
                            {opening.membership ? (
                                <p className="text-lg leading-snug font-bold text-balance">
                                    {opening.membership}
                                </p>
                            ) : null}
                            {opening.firstYear ? (
                                <p
                                    className="text-lg leading-snug font-bold text-balance"
                                    style={{ color: newYearRecapPalette.gold }}
                                >
                                    {opening.firstYear}
                                </p>
                            ) : null}
                            <p
                                className="mt-1 text-balance"
                                style={{ color: newYearRecapPalette.softInk }}
                            >
                                {opening.intro}
                            </p>
                        </div>
                    ) : (
                        <div>
                            <p className="text-lg leading-snug font-bold text-balance">
                                Hvala ti što si dio Gredica.
                            </p>
                            {failed ? (
                                // The closing page cannot be reached now.
                                <p
                                    className="mt-1 text-balance"
                                    style={{
                                        color: newYearRecapPalette.softInk,
                                    }}
                                >
                                    Želimo ti još plodniju novu godinu!
                                </p>
                            ) : (
                                <p
                                    className="mt-1"
                                    role="status"
                                    style={{
                                        color: newYearRecapPalette.softInk,
                                    }}
                                >
                                    Zbrajamo tvoju godinu…
                                </p>
                            )}
                        </div>
                    )}
                </div>
            </NewYearRecapSky>
            {failed && !opening ? (
                <GameNotice role="alert" tone="ripe">
                    Pregled godine nije se učitao. Provjeri vezu i pokušaj
                    ponovno.
                </GameNotice>
            ) : null}
        </>
    );
}
