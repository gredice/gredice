import { createContext } from 'react';

export function createStaticPacketPreviewConfig(shadowSize: number) {
    let topologyRevision = 0;
    return {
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
