'use client';

import { useEffect, useMemo, useState } from 'react';
import {
    ClampToEdgeWrapping,
    LinearFilter,
    LinearMipmapLinearFilter,
    SRGBColorSpace,
    type Texture,
    TextureLoader,
} from 'three';
import { useGameState } from '../useGameState';
import type { SpriteAtlasAssetPaths } from './types';

const textureCache = new Map<string, Promise<Texture>>();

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

async function loadTexture(url: string, fallbackUrl?: string) {
    const loader = new TextureLoader();
    let texture: Texture;
    try {
        texture = await loader.loadAsync(url);
    } catch (error) {
        if (!fallbackUrl || fallbackUrl === url) {
            throw error;
        }

        texture = await loader.loadAsync(fallbackUrl);
    }

    texture.wrapS = ClampToEdgeWrapping;
    texture.wrapT = ClampToEdgeWrapping;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.colorSpace = SRGBColorSpace;
    texture.needsUpdate = true;

    return texture;
}

export function useSpriteAtlasTexture(
    assetPaths: SpriteAtlasAssetPaths | null,
) {
    const spriteBaseUrl = useGameState((state) => state.spriteBaseUrl);
    const resolvedUrls = useMemo(
        () =>
            assetPaths
                ? {
                      primary: resolveAppAssetUrl(
                          spriteBaseUrl,
                          assetPaths.webpUrl,
                      ),
                      fallback: resolveAppAssetUrl(
                          spriteBaseUrl,
                          assetPaths.pngUrl,
                      ),
                  }
                : null,
        [spriteBaseUrl, assetPaths],
    );
    const cacheKey = resolvedUrls
        ? `${resolvedUrls.primary}|${resolvedUrls.fallback}`
        : null;
    const [result, setResult] = useState<{
        cacheKey: string;
        texture: Texture | null;
        error: Error | null;
    }>();

    useEffect(() => {
        if (!resolvedUrls || !cacheKey) return;

        let cancelled = false;
        let request = textureCache.get(cacheKey);

        if (!request) {
            request = loadTexture(resolvedUrls.primary, resolvedUrls.fallback);
            textureCache.set(cacheKey, request);
            request.catch(() => textureCache.delete(cacheKey));
        }

        request
            .then((loadedTexture) => {
                if (cancelled) {
                    return;
                }

                setResult({ cacheKey, texture: loadedTexture, error: null });
            })
            .catch((loadError) => {
                if (cancelled) {
                    return;
                }

                setResult({
                    cacheKey,
                    texture: null,
                    error: toError(loadError),
                });
            });

        return () => {
            cancelled = true;
        };
    }, [cacheKey, resolvedUrls]);

    const current = result?.cacheKey === cacheKey ? result : undefined;
    return { error: current?.error ?? null, texture: current?.texture ?? null };
}
