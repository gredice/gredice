import type { PropsWithChildren } from 'react';
import type { Block } from '../types/Block';
import { GardenBlockSelectableGroup } from './GardenBlockSelectableGroup';
import { GiftBoxSelectableGroup } from './GiftBoxSelectableGroup';
import { WoodenSignSelectableGroup } from './WoodenSignSelectableGroup';

export function SelectableGroup({
    children,
    block,
}: PropsWithChildren<{ block: Block }>) {
    if (block.name.startsWith('GiftBox_')) {
        return (
            <GiftBoxSelectableGroup block={block}>
                {children}
            </GiftBoxSelectableGroup>
        );
    }

    if (block.name === 'WoodenSign') {
        return (
            <WoodenSignSelectableGroup block={block}>
                {children}
            </WoodenSignSelectableGroup>
        );
    }

    if (block.name === 'Raised_Bed' || block.name === 'GardenBox') {
        return (
            <GardenBlockSelectableGroup block={block}>
                {children}
            </GardenBlockSelectableGroup>
        );
    }
    return <>{children}</>;
}
