import type { PropsWithChildren } from 'react';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import type { Block } from '../types/Block';
import { findRaisedBedByBlockId } from '../utils/raisedBedBlocks';
import { GardenBoxSelectableGroup } from './GardenBoxSelectableGroup';
import { RaisedBedSelectableGroup } from './RaisedBedSelectableGroup';

export function GardenBlockSelectableGroup({
    block,
    children,
}: PropsWithChildren<{ block: Block }>) {
    const { data: garden } = useCurrentGarden();
    if (block.name === 'GardenBox') {
        if (garden?.isSandbox) {
            return <>{children}</>;
        }

        return (
            <GardenBoxSelectableGroup block={block}>
                {children}
            </GardenBoxSelectableGroup>
        );
    }

    const raisedBed = findRaisedBedByBlockId(garden, block.id);
    return raisedBed ? (
        <RaisedBedSelectableGroup block={block} raisedBedName={raisedBed.name}>
            {children}
        </RaisedBedSelectableGroup>
    ) : (
        children
    );
}
