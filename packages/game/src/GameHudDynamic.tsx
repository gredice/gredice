'use client';

import dynamic from 'next/dynamic';

export const GameHudDynamic = dynamic(
    () => import('./GameHud').then((module) => module.GameHud),
    { ssr: false },
);
