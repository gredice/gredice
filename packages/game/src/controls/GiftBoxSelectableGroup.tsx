import type { PropsWithChildren } from 'react';
import type { Block } from '../types/Block';
import { useGiftBoxParam } from '../useUrlState';
import { BlockSelectionGroup } from './BlockSelectionGroup';

export function GiftBoxSelectableGroup({
    children,
    block,
}: PropsWithChildren<{ block: Block }>) {
    const [, setGiftBoxParam] = useGiftBoxParam();

    function handleSelected() {
        setGiftBoxParam(block.id);
    }

    return (
        <BlockSelectionGroup block={block} onSelect={handleSelected}>
            {children}
        </BlockSelectionGroup>
    );
}
