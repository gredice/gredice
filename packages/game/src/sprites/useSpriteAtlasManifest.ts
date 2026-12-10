'use client';

import { useEffect, useMemo, useState } from 'react';
import { useGameState } from '../useGameState';
import type { SpriteAtlasManifest } from './types';

const manifestCache = new Map<string, Promise<SpriteAtlasManifest>>();

function toError(error: unknown) {
    return error instanceof Error ? error : new Error(String(error));
}

function resolveAppAssetUrl(appBaseUrl: string, assetPath: string) {
    if (/^https?:\/\//u.test(assetPath)) {
        return assetPath;
    }

    const normalizedBase = appBaseUrl.replace(/\/$/u, '');
    const normalizedPath = assetPath.startsWith('/')
        ? assetPath
        : `/${assetPath}`;

    return `${normalizedBase}${normalizedPath}`;
}

async function loadSpriteAtlasManifest(url: string) {
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`Unable to load sprite atlas manifest from ${url}.`);
    }

    return (await response.json()) as SpriteAtlasManifest;
}

export function useSpriteAtlasManifest(manifestUrl: string) {
    const spriteBaseUrl = useGameState((state) => state.spriteBaseUrl);
    const resolvedManifestUrl = useMemo(
        () => resolveAppAssetUrl(spriteBaseUrl, manifestUrl),
        [spriteBaseUrl, manifestUrl],
    );
    const [result, setResult] = useState<{
        url: string;
        manifest: SpriteAtlasManifest | null;
        error: Error | null;
    }>();

    useEffect(() => {
        let cancelled = false;
        let request = manifestCache.get(resolvedManifestUrl);

        if (!request) {
            request = loadSpriteAtlasManifest(resolvedManifestUrl);
            manifestCache.set(resolvedManifestUrl, request);
            request.catch(() => manifestCache.delete(resolvedManifestUrl));
        }

        request
            .then((manifest) => {
                if (cancelled) {
                    return;
                }

                setResult({ url: resolvedManifestUrl, manifest, error: null });
            })
            .catch((loadError) => {
                if (cancelled) {
                    return;
                }

                setResult({
                    url: resolvedManifestUrl,
                    manifest: null,
                    error: toError(loadError),
                });
            });

        return () => {
            cancelled = true;
        };
    }, [resolvedManifestUrl]);

    const current = result?.url === resolvedManifestUrl ? result : undefined;
    return {
        error: current?.error ?? null,
        manifest: current?.manifest ?? null,
    };
}
