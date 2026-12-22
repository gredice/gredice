'use client';

import { useLayoutEffect, useRef } from 'react';
import { readReducedMotion } from '../../hooks/usePrefersReducedMotion';

function readDurationMs(value: string, fallback: number) {
    const amount = Number.parseFloat(value);
    if (!Number.isFinite(amount)) return fallback;
    return value.trim().endsWith('ms') ? amount : amount * 1000;
}

/** How far a row still stands from its place, in px, while it slides. */
function readSlideOffset(row: HTMLElement) {
    const translate = getComputedStyle(row).translate;
    if (!translate || translate === 'none') return 0;
    const [, y = '0'] = translate.split(/\s+/u);
    const offset = Number.parseFloat(y);
    return Number.isFinite(offset) ? offset : 0;
}

/**
 * Rows that change places slide to their new place instead of jumping
 * there (GAME_UI.md "Motion"): put the ref on the list and pass the order
 * of its rows, by id. Only a re-sort moves anything, when the same rows
 * come back in another order, such as an operation going to the top once
 * it is in the basket. When rows are filtered in or out, every slide
 * stops and the rows stand in their places.
 *
 * Each row is moved with `translate` from where it was drawn, so its
 * layout box is already in its new place and nothing measured moves. A
 * row re-sorted while it still slides starts again from where it is seen,
 * not from where it was going. Under reduced motion the rows simply stand
 * in their new order.
 */
export function useListReorderMotion<TElement extends HTMLElement>(
    order: readonly (string | number)[],
) {
    const ref = useRef<TElement>(null);
    const positions = useRef(new WeakMap<Element, number>());
    const slides = useRef(new Map<Element, Animation>());
    const previousOrder = useRef<readonly (string | number)[]>([]);

    // Runs after every commit, so the places are those last laid out.
    useLayoutEffect(() => {
        const list = ref.current;
        const before = previousOrder.current;
        previousOrder.current = order;
        if (!list) return;

        const sameRows =
            before.length === order.length &&
            order.every((id) => before.includes(id));
        const resorted =
            sameRows && before.some((id, index) => id !== order[index]);

        // Read every row before anything starts to move.
        const rows = Array.from(list.children).flatMap((row) => {
            if (!(row instanceof HTMLElement)) return [];
            const slide = slides.current.get(row);
            return [
                {
                    from: positions.current.get(row),
                    offset:
                        slide?.playState === 'running'
                            ? readSlideOffset(row)
                            : 0,
                    row,
                    top: row.offsetTop,
                },
            ];
        });
        for (const { row, top } of rows) positions.current.set(row, top);

        const stopAll = () => {
            for (const slide of slides.current.values()) slide.cancel();
            slides.current.clear();
        };
        if (!sameRows || (resorted && readReducedMotion())) {
            stopAll();
            return;
        }
        if (!resorted) return;

        const style = getComputedStyle(list);
        const duration = readDurationMs(
            style.getPropertyValue('--motion-duration-enter'),
            220,
        );
        const easing =
            style.getPropertyValue('--motion-ease-out').trim() || 'ease-out';
        for (const { from, offset, row, top } of rows) {
            if (from === undefined) continue;
            const seenAt = from + offset;
            slides.current.get(row)?.cancel();
            slides.current.delete(row);
            if (Math.abs(seenAt - top) < 0.5) continue;
            // The promoted row passes in front of those moving down.
            const zIndex = seenAt > top ? 1 : 0;
            const slide = row.animate(
                [
                    { translate: `0 ${seenAt - top}px`, zIndex },
                    { translate: '0 0', zIndex },
                ],
                { duration, easing },
            );
            slides.current.set(row, slide);
            const forget = () => {
                if (slides.current.get(row) === slide) {
                    slides.current.delete(row);
                }
            };
            slide.finished.then(forget, forget);
        }
    });

    return ref;
}
