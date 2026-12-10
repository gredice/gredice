import { createContext, useContext } from 'react';

export type StaticPacketPreviewMode =
    | 'webgpu'
    | 'webgpu-opaque'
    | 'webgl-opaque';

export function createStaticPacketPreviewConfig(
    shadowSize: number,
    mode: StaticPacketPreviewMode = 'webgpu',
) {
    let topologyRevision = 0;
    return {
        mode,
        shadowSize,
        readTopologyRevision: () => topologyRevision,
        markTopologyChanged: () => {
            topologyRevision++;
        },
    };
}

export const StaticPacketPreviewContext = createContext<ReturnType<
    typeof createStaticPacketPreviewConfig
> | null>(null);

export function useGardenProjectionEnabled() {
    const preview = useContext(StaticPacketPreviewContext);
    return (
        preview?.mode === 'webgpu-opaque' || preview?.mode === 'webgl-opaque'
    );
}
