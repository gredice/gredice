import { Book, User } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { $createLinkNode, $isLinkNode } from '@lexical/link';
import {
    $createTextNode,
    $getNodeByKey,
    $getSelection,
    $isRangeSelection,
    $isTextNode,
    HISTORY_PUSH_TAG,
    type LexicalEditor,
} from 'lexical';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { normalizeAdminNavSearch } from '../../../components/admin/navigation/adminNavModel';
import type { Summary } from './knowledgeModel';

function trigger() {
    const selection = $getSelection();
    if (!$isRangeSelection(selection) || !selection.isCollapsed()) return;
    const node = selection.anchor.getNode();
    if (
        !$isTextNode(node) ||
        $isLinkNode(node.getParent()) ||
        node.hasFormat('code')
    )
        return;
    const end = selection.anchor.offset;
    const query = /(?:^|\s)@([^\s@]{0,64})$/u.exec(
        node.getTextContent().slice(0, end),
    )?.[1];
    if (query === undefined) return;
    return { key: node.getKey(), start: end - query.length - 1, end, query };
}

export function KnowledgeMentions({
    editor,
    root,
    rows,
    people,
}: {
    editor: LexicalEditor;
    root: HTMLElement;
    rows: Summary[];
    people: { id: string; name: string; mentionKey?: string }[];
}) {
    const [anchor, setAnchor] = useState<
        NonNullable<ReturnType<typeof trigger>> & { top: number; left: number }
    >();
    const [active, setActive] = useState(0);
    const popup = useRef<HTMLFieldSetElement>(null);
    useEffect(() => {
        function hide() {
            setAnchor(undefined);
        }
        const unregister = editor.registerUpdateListener(
            ({ editorState, dirtyLeaves }) => {
                const match = editorState.read(trigger);
                if (!match || document.activeElement !== root) return hide();
                if (!dirtyLeaves.has(match.key)) return;
                const selection = document.getSelection();
                if (!selection?.rangeCount) return hide();
                const rect = selection.getRangeAt(0).getBoundingClientRect();
                const left = Math.max(8, Math.min(innerWidth - 280, rect.left));
                const top =
                    rect.bottom + 250 < innerHeight
                        ? rect.bottom + 6
                        : Math.max(8, rect.top - 244);
                setAnchor({ ...match, left, top });
                setActive(0);
            },
        );
        function onScroll(event: Event) {
            if (
                !(
                    event.target instanceof Node &&
                    popup.current?.contains(event.target)
                )
            )
                hide();
        }
        root.addEventListener('blur', hide);
        window.addEventListener('scroll', onScroll, true);
        window.addEventListener('resize', hide);
        return () => {
            unregister();
            root.removeEventListener('blur', hide);
            window.removeEventListener('resize', hide);
            window.removeEventListener('scroll', onScroll, true);
        };
    }, [editor, root]);
    const search = normalizeAdminNavSearch(anchor?.query ?? '');
    const choices = anchor
        ? [
              ...people
                  .filter((p) =>
                      normalizeAdminNavSearch(p.name).includes(search),
                  )
                  .slice(0, 6)
                  .map((p) => ({
                      id: p.id,
                      name: p.name,
                      person: true,
                      mentionKey: p.mentionKey,
                  })),
              ...rows
                  .filter((row) =>
                      normalizeAdminNavSearch(row.title).includes(search),
                  )
                  .slice(0, 12)
                  .map((row) => ({
                      id: row.id,
                      name: row.title,
                      person: false,
                  })),
          ]
        : [];
    function choose(choice: (typeof choices)[number]) {
        if (!anchor) return;
        setAnchor(undefined);
        editor.update(
            () => {
                const node = $getNodeByKey(anchor.key);
                if (
                    !$isTextNode(node) ||
                    node.getTextContent().slice(anchor.start, anchor.end) !==
                        `@${anchor.query}`
                )
                    return;
                const selection = node.select(anchor.start, anchor.end);
                const person = $createTextNode(`@${choice.name}`);
                const mention = choice.person
                    ? 'mentionKey' in choice && choice.mentionKey
                        ? $createLinkNode(
                              `#member-${choice.mentionKey}`,
                          ).append(person)
                        : person
                    : $createLinkNode(`/knowledge/${choice.id}`).append(
                          $createTextNode(choice.name),
                      );
                const space = $createTextNode(' ');
                selection.insertNodes([mention, space]);
                space.selectEnd();
            },
            { tag: HISTORY_PUSH_TAG, discrete: true },
        );
    }
    useEffect(() => {
        if (!choices.length) return;
        const keydown = (event: KeyboardEvent) => {
            if (
                event.isComposing ||
                event.ctrlKey ||
                event.metaKey ||
                event.altKey ||
                !['ArrowUp', 'ArrowDown', 'Enter', 'Escape'].includes(event.key)
            )
                return;
            event.preventDefault();
            event.stopPropagation();
            if (event.key === 'Escape') setAnchor(undefined);
            else if (event.key === 'Enter')
                choose(choices[active] ?? choices[0]);
            else
                setActive(
                    (active +
                        (event.key === 'ArrowDown' ? 1 : -1) +
                        choices.length) %
                        choices.length,
                );
        };
        root.addEventListener('keydown', keydown, true);
        return () => root.removeEventListener('keydown', keydown, true);
    });
    useEffect(() => {
        popup.current
            ?.querySelectorAll('button')
            [active]?.scrollIntoView({ block: 'nearest' });
    }, [active]);
    if (!anchor || !choices.length) return null;
    return createPortal(
        <fieldset
            ref={popup}
            aria-label="Spomeni osobu ili stranicu"
            className="ph-no-capture fixed z-[80] max-h-[min(15rem,60dvh)] w-[17rem] max-w-[calc(100vw-1rem)] overflow-auto overscroll-contain rounded-xl border bg-popover p-1.5 text-sm text-popover-foreground shadow-lg"
            style={{ top: anchor.top, left: anchor.left }}
        >
            {choices.map((choice, index) => (
                <button
                    type="button"
                    key={(choice.person ? 'person' : 'page') + choice.id}
                    tabIndex={-1}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(choice)}
                    className={cx(
                        'flex w-full items-center gap-2 rounded-md p-2 text-left hover:bg-accent',
                        active === index && 'bg-accent',
                    )}
                >
                    {choice.person ? (
                        <User className="size-4 shrink-0" />
                    ) : (
                        <Book className="size-4 shrink-0" />
                    )}
                    <span className="truncate">
                        {choice.person ? '@' : ''}
                        {choice.name}
                    </span>
                </button>
            ))}
        </fieldset>,
        root.closest('[role="dialog"]') ?? document.body,
    );
}
