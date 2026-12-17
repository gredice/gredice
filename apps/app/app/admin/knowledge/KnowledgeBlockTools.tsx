import { Add, Drag } from '@gredice/ui/icons';
import {
    applyListType$,
    insertCodeBlock$,
    insertMarkdown$,
    insertTable$,
    insertThematicBreak$,
    openLinkEditDialog$,
    rootEditor$,
    useCellValue,
    usePublisher,
} from '@mdxeditor/editor';
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
    type BlockCommand,
    KnowledgeBlockMenu,
    type MenuState,
} from './KnowledgeBlockMenu';
import { insertDatabase } from './KnowledgeDatabaseBlock';
import { KnowledgeMentions } from './KnowledgeMentions';
import {
    type Block,
    changeBlock,
    editorBlock,
    prepareBlock,
    reorderBlock,
} from './knowledgeBlocks';
import { changeColumns } from './knowledgeColumnBlocks';
import { inlineImage, knowledgeLink, type Summary } from './knowledgeModel';
import { useKnowledgeSelection } from './useKnowledgeSelection';

export const BlockContext = createContext<{
    upload: (file: File) => Promise<string>;
    rows: Summary[];
    people: { id: string; name: string; mentionKey?: string }[];
    createPage?: (title: string) => Promise<{ id: string; title: string }>;
    onError: (message: string) => void;
} | null>(null);

export function KnowledgeBlockTools() {
    const editor = useCellValue(rootEditor$);
    const context = useContext(BlockContext);
    const setList = usePublisher(applyListType$);
    const table = usePublisher(insertTable$);
    const code = usePublisher(insertCodeBlock$);
    const divider = usePublisher(insertThematicBreak$);
    const link = usePublisher(openLinkEditDialog$);
    const insert = usePublisher(insertMarkdown$);
    const [handle, setHandle] = useState<{
        block: Block;
        top: number;
        left: number;
    }>();
    const [menu, setMenu] = useState<MenuState>();
    const [line, setLine] = useState<{
        top: number;
        left: number;
        width: number;
    }>();
    const drag = useRef<{
        x: number;
        y: number;
        target?: Block;
        after?: boolean;
    } | null>(null);
    const file = useRef<HTMLInputElement>(null);
    const uploadAt = useRef<Block | null>(null);
    const [root, setRoot] = useState<HTMLElement | null>(null);
    useEffect(
        () => editor?.registerRootListener((element) => setRoot(element)),
        [editor],
    );
    const host = root?.parentElement;
    useKnowledgeSelection(root);
    const open = useCallback(
        (block: Block, mode: MenuState['mode']) => {
            const anchor = editor?.getElementByKey(block.key);
            if (!anchor || !root) return;
            const { top, left } = anchor.getBoundingClientRect();
            const height = Math.min(window.innerHeight * 0.75, 336);
            setMenu({
                block,
                mode,
                top: Math.max(
                    8,
                    Math.min(top + 30, window.innerHeight - height - 8),
                ),
                left: Math.max(8, Math.min(left, window.innerWidth - 264)),
            });
        },
        [editor, root],
    );
    useEffect(() => {
        if (!editor || !root || !host) return;
        function position(block?: Block) {
            if (!editor || !host || !block || drag.current) return;
            const element = editor.getElementByKey(block.key);
            if (!element) return;
            const rect = element.getBoundingClientRect();
            const bounds = host.getBoundingClientRect();
            const top = rect.top - bounds.top;
            const left = block.inColumn
                ? Math.max(0, rect.left - bounds.left - 44)
                : 0;
            setHandle((prev) =>
                prev?.block.key === block.key &&
                prev.top === top &&
                prev.left === left &&
                prev.block.inColumn === block.inColumn &&
                prev.block.type === block.type &&
                prev.block.first === block.first &&
                prev.block.last === block.last &&
                prev.block.empty === block.empty
                    ? prev
                    : { block, top, left },
            );
        }
        const hover = (event: PointerEvent) => {
            // Editors inside table cells have their own Lexical node trees.
            let element = event.target instanceof Element ? event.target : null;
            while (
                element &&
                element !== root &&
                element.parentElement !== root &&
                !element.parentElement?.hasAttribute('data-knowledge-column')
            )
                element = element.parentElement;
            if (
                element &&
                element !== root &&
                !element.hasAttribute('data-knowledge-columns')
            )
                position(editorBlock(editor, element));
        };
        function shortcut(event: KeyboardEvent | InputEvent) {
            if (!editor || event.isComposing || event.defaultPrevented) return;
            if (
                event.target instanceof Element &&
                (event.target.closest(
                    'input,textarea,select,[data-knowledge-database]',
                ) ||
                    event.target.closest('[contenteditable="true"]') !== root)
            )
                return;
            const key = event instanceof KeyboardEvent ? event.key : event.data;
            const mod =
                event instanceof KeyboardEvent &&
                (event.ctrlKey || event.metaKey);
            if (key !== '/' && !mod) return;
            // A keydown can precede Lexical's selection update after a click
            // into a newly loaded, empty column.
            const anchor = document.getSelection()?.anchorNode;
            const block =
                editorBlock(
                    editor,
                    anchor && root?.contains(anchor) ? anchor : null,
                ) ?? editorBlock(editor);
            if (!block) return;
            let command: (() => void) | undefined;
            if (
                key === '/' &&
                (mod || (block.type === 'paragraph' && block.empty))
            )
                command = () => open(block, mod ? 'edit' : 'slash');
            if (mod && event instanceof KeyboardEvent) {
                if (key?.toLowerCase() === 'd')
                    command = () => changeBlock(editor, block.key, 'duplicate');
                if (event.shiftKey && key === 'ArrowUp')
                    command = () => changeBlock(editor, block.key, 'up');
                if (event.shiftKey && key === 'ArrowDown')
                    command = () => changeBlock(editor, block.key, 'down');
                if (event.shiftKey && key === 'Backspace')
                    command = () => changeBlock(editor, block.key, 'delete');
            }
            if (command) {
                event.preventDefault();
                event.stopPropagation();
                command();
            }
        }
        const update = () => position(editorBlock(editor));
        update();
        const unsubscribe = editor.registerUpdateListener(update);
        const resize = new ResizeObserver(update);
        resize.observe(root);
        root.addEventListener('pointermove', hover);
        root.addEventListener('keydown', shortcut, true);
        root.addEventListener('beforeinput', shortcut, true);
        return () => {
            unsubscribe();
            resize.disconnect();
            root.removeEventListener('pointermove', hover);
            root.removeEventListener('keydown', shortcut, true);
            root.removeEventListener('beforeinput', shortcut, true);
        };
    }, [editor, root, host, open]);
    if (!editor || !root || !host || !context || !handle) return null;
    const { block, top, left } = handle;
    const toolsStyle = { top, '--block-left': `${left}px` };
    function close(refocus: boolean, text?: string) {
        setMenu(undefined);
        if (refocus) editor?.focus();
        if (text && editor && menu) {
            prepareBlock(editor, menu.block.key, false);
            insert(text);
        }
    }
    function choose(id: BlockCommand, row?: Pick<Summary, 'id' | 'title'>) {
        if (!menu || !editor) return;
        const target = menu.block;
        close(false);
        if (id === 'file') {
            uploadAt.current = target;
            file.current?.click();
            return;
        }
        if (
            id === 'up' ||
            id === 'down' ||
            id === 'duplicate' ||
            id === 'delete'
        ) {
            changeBlock(editor, target.key, id);
            return;
        }
        const below = menu.mode === 'insert';
        if (id === 'twoColumns' || id === 'threeColumns' || id === 'unwrap') {
            changeColumns(
                editor,
                target.key,
                id === 'twoColumns' ? 2 : id === 'threeColumns' ? 3 : 'unwrap',
                menu.mode,
            );
            return;
        }
        if (
            id === 'paragraph' ||
            id === 'quote' ||
            id === 'h1' ||
            id === 'h2' ||
            id === 'h3'
        ) {
            prepareBlock(editor, target.key, below, id);
            return;
        }
        if (id === 'database') {
            if (row) insertDatabase(editor, target.key, row.id, below);
            return;
        }
        prepareBlock(editor, target.key, below);
        switch (id) {
            case 'number':
            case 'check':
            case 'bullet':
                setList(id);
                break;
            case 'table':
                table({ rows: 3, columns: 3 });
                break;
            case 'divider':
                divider();
                break;
            case 'code':
                code({ code: '', language: '' });
                break;
            case 'link':
                link();
                break;
            case 'page':
                if (row)
                    insert(knowledgeLink(row.title, `/knowledge/${row.id}`));
                break;
        }
    }
    return createPortal(
        <>
            <div
                data-block-tools=""
                className="absolute z-10 flex items-center text-muted-foreground"
                style={toolsStyle}
            >
                <button
                    type="button"
                    className="rounded px-0.5 py-1 hover:bg-accent focus-visible:bg-accent"
                    aria-label="Dodaj blok ispod"
                    title="Dodaj blok ispod"
                    onClick={() => open(block, 'insert')}
                >
                    <Add className="size-4" />
                </button>
                <button
                    type="button"
                    aria-label="Radnje bloka"
                    title="Povucite za premještanje ili kliknite za radnje"
                    className="touch-none cursor-grab rounded px-0.5 py-1 hover:bg-accent focus-visible:bg-accent active:cursor-grabbing"
                    onPointerDown={(event) => {
                        if (event.button !== 0) return;
                        drag.current = { x: event.clientX, y: event.clientY };
                        event.currentTarget.setPointerCapture(event.pointerId);
                    }}
                    onPointerMove={(event) => {
                        if (
                            !drag.current ||
                            Math.hypot(
                                drag.current.x - event.clientX,
                                drag.current.y - event.clientY,
                            ) < 4
                        )
                            return;
                        const column = document
                            .elementFromPoint(event.clientX, event.clientY)
                            ?.closest('[data-knowledge-column]');
                        const container =
                            column &&
                            root.contains(column) &&
                            block.type !== 'knowledge-columns'
                                ? column
                                : root;
                        const children = Array.from(container.children);
                        const el =
                            children.find(
                                (child) =>
                                    child.getBoundingClientRect().bottom >=
                                    event.clientY,
                            ) ?? children.at(-1);
                        if (!el) return;
                        const rect = el.getBoundingClientRect();
                        const after =
                            event.clientY > rect.top + rect.height / 2;
                        drag.current.target = editorBlock(editor, el);
                        drag.current.after = after;
                        const hostRect = host.getBoundingClientRect();
                        setLine({
                            top:
                                (after ? rect.bottom : rect.top) - hostRect.top,
                            left: rect.left - hostRect.left,
                            width: rect.width,
                        });
                    }}
                    onPointerCancel={() => {
                        drag.current = null;
                        setLine(undefined);
                    }}
                    onPointerUp={() => {
                        const state = drag.current;
                        drag.current = null;
                        if (state?.target)
                            reorderBlock(
                                editor,
                                block.key,
                                state.target.key,
                                !!state.after,
                            );
                        else if (state) open(block, 'edit');
                        setLine(undefined);
                    }}
                    onClick={(event) => {
                        if (!event.detail) open(block, 'edit');
                    }}
                >
                    <Drag className="size-4" />
                </button>
            </div>
            <KnowledgeMentions
                editor={editor}
                root={root}
                rows={context.rows}
                people={context.people}
            />
            {line !== undefined && (
                <div
                    className="pointer-events-none absolute z-10 h-0.5 bg-primary"
                    style={{
                        top: line.top,
                        left: `min(100%, ${line.left}px)`,
                        width: `clamp(0px, 100% - ${line.left}px, ${line.width}px)`,
                    }}
                />
            )}
            {menu &&
                createPortal(
                    <KnowledgeBlockMenu
                        menu={menu}
                        close={close}
                        choose={choose}
                        rows={context.rows}
                        createPage={context.createPage}
                    />,
                    root.closest('[role="dialog"]') ?? document.body,
                )}
            <input
                ref={file}
                type="file"
                hidden
                aria-label="Prenesi prilog u blok"
                onChange={async (event) => {
                    const selected = event.target.files?.[0];
                    const at = uploadAt.current;
                    event.target.value = '';
                    if (!selected || !at) return;
                    context.onError('');
                    try {
                        const path = await context.upload(selected);
                        if (!editor.getElementByKey(at.key)) {
                            context.onError(
                                'Blok je uklonjen. Datoteka je dostupna među prilozima prostora.',
                            );
                            return;
                        }
                        prepareBlock(editor, at.key, true);
                        insert(
                            knowledgeLink(
                                selected.name,
                                path,
                                inlineImage(selected.type),
                            ),
                        );
                    } catch (error) {
                        context.onError(
                            error instanceof Error
                                ? error.message
                                : 'Prijenos nije uspio.',
                        );
                    }
                }}
            />
        </>,
        host,
    );
}
