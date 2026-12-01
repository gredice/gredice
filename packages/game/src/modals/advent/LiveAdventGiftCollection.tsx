'use client';

import { Vector3 } from 'three';
import type { AdventReceipt } from '../../hooks/adventCampaignRequests';
import { useAdventCalendar2025 } from '../../hooks/useAdventCalendar';
import { useCurrentGarden } from '../../hooks/useCurrentGarden';
import { usePrefersReducedMotion } from '../../scene/IdleBreathingMotion';
import { useGameState } from '../../useGameState';
import { getAdventDecorationProgress } from '../../utils/adventGiftHistory';
import { AdventGiftCollection } from './AdventGiftCollection';

export function LiveAdventGiftCollection({
    receipts,
    onBack,
    onClose,
    onOpenReceipt,
}: {
    receipts: readonly AdventReceipt[];
    onBack: () => void;
    onClose?: () => void;
    onOpenReceipt: (receipt: AdventReceipt) => void;
}) {
    const { data: garden, isPending: gardenPending } = useCurrentGarden();
    const { data: historical } = useAdventCalendar2025();
    const camera = useGameState((state) => state.gameCamera);
    const reducedMotion = usePrefersReducedMotion();
    const treeStack = garden?.stacks.find((stack) =>
        stack.blocks.some((block) => block.name === 'PineAdvent'),
    );
    const tree = treeStack?.blocks.find((block) => block.name === 'PineAdvent');

    return (
        <AdventGiftCollection
            receipts={receipts}
            progress={getAdventDecorationProgress(
                receipts,
                historical,
                tree?.variant,
            )}
            hasTree={gardenPending ? undefined : Boolean(treeStack)}
            onBack={onBack}
            onOpenReceipt={onOpenReceipt}
            onShowTree={
                treeStack && onClose
                    ? () => {
                          const { x, y, z } = treeStack.position;
                          if (camera) {
                              camera.focus(new Vector3(x, y, z), {
                                  immediate: reducedMotion,
                              });
                          } else {
                              const cells =
                                  document.querySelectorAll<HTMLElement>(
                                      '[data-garden-grid-position="true"]',
                                  );
                              for (const cell of cells) {
                                  if (
                                      cell.dataset.gardenX === String(x) &&
                                      cell.dataset.gardenZ === String(z)
                                  ) {
                                      cell.scrollIntoView({
                                          block: 'center',
                                          inline: 'center',
                                          behavior: reducedMotion
                                              ? 'instant'
                                              : 'smooth',
                                      });
                                      break;
                                  }
                              }
                          }
                          onClose();
                      }
                    : undefined
            }
        />
    );
}
