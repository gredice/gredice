import { useEffect } from 'react';

// Keep MDXEditor's toolbar in its own editor so its link dialog, commands
// and keyboard bindings continue to work with the current Lexical selection.
export function useKnowledgeSelection(root: HTMLElement | null) {
    useEffect(() => {
        if (!root) return;
        const toolbar = root
            .closest('.mdxeditor')
            ?.querySelector<HTMLElement>('.mdxeditor-toolbar');
        if (!toolbar) return;
        const position = () => {
            const selection = document.getSelection();
            if (
                !selection?.rangeCount ||
                selection.isCollapsed ||
                !root.contains(selection.anchorNode) ||
                !root.contains(selection.focusNode) ||
                selection.anchorNode?.parentElement?.closest(
                    '[data-knowledge-database]',
                ) ||
                selection.focusNode?.parentElement?.closest(
                    '[data-knowledge-database]',
                )
            ) {
                if (!toolbar.contains(document.activeElement))
                    toolbar.style.visibility = 'hidden';
                return;
            }
            const rect = selection.getRangeAt(0).getBoundingClientRect();
            const { width, height } = toolbar.getBoundingClientRect();
            if (rect.bottom < 0 || rect.top > innerHeight || !rect.width) {
                toolbar.style.visibility = 'hidden';
                return;
            }
            const x = Math.min(
                innerWidth - width - 8,
                rect.left + (rect.width - width) / 2,
            );
            const y =
                rect.top > height + 10
                    ? rect.top - height - 8
                    : Math.min(innerHeight - height - 8, rect.bottom + 8);
            toolbar.style.left = `${Math.max(8, x)}px`;
            toolbar.style.top = `${Math.max(8, y)}px`;
            toolbar.style.visibility = 'visible';
        };
        document.addEventListener('selectionchange', position);
        window.addEventListener('scroll', position, true);
        window.addEventListener('resize', position);
        toolbar.addEventListener('focusout', position);
        return () => {
            document.removeEventListener('selectionchange', position);
            window.removeEventListener('scroll', position, true);
            window.removeEventListener('resize', position);
            toolbar.removeEventListener('focusout', position);
        };
    }, [root]);
}
