// A page and its open record can both be edited at the same time. Keep
// callbacks with the corresponding editor instead of global draft content.
const saves = new WeakMap<Element, () => Promise<boolean>>();

export function registerKnowledgeDraft(
    element: Element,
    save: () => Promise<boolean>,
) {
    saves.set(element, save);
    return () => {
        saves.delete(element);
    };
}

async function saveEditors(container: ParentNode) {
    const editors = container.querySelectorAll('[data-knowledge-draft]');
    for (const editor of editors) {
        const save = saves.get(editor);
        if (!save || !(await save())) {
            editor
                .querySelector('[role="alert"]')
                ?.scrollIntoView({ block: 'nearest' });
            return false;
        }
    }
    // Let React commit successful saves before allowing another navigation.
    // Further typing during a request must keep the new draft on screen.
    if (editors.length && container.querySelector('[data-knowledge-draft]')) {
        await new Promise<void>((done) => {
            const finish = () => {
                observer.disconnect();
                window.clearTimeout(timer);
                done();
            };
            const observer = new MutationObserver(() => {
                if (!container.querySelector('[data-knowledge-draft]'))
                    finish();
            });
            observer.observe(container, {
                subtree: true,
                attributes: true,
                attributeFilter: ['data-knowledge-draft'],
                childList: true,
            });
            const timer = window.setTimeout(finish, 300);
        });
    }
    return !container.querySelector('[data-knowledge-draft]');
}

// Actions that change the current page must not run while another
// editor or an unpublished reply still needs the user's attention.
export function hasKnowledgeDraft(container: ParentNode = document) {
    return !!container.querySelector(
        '[data-knowledge-draft], [data-comment-draft]',
    );
}

export async function flushKnowledgeDrafts(container: ParentNode = document) {
    return (
        (await saveEditors(container)) &&
        !container.querySelector('[data-comment-draft]')
    );
}

let navigation = 0;
export function saveBeforeLink(event: MouseEvent) {
    if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element) ||
        !document.querySelector('[data-knowledge-draft]')
    )
        return;
    const link = event.target.closest('a[href]');
    if (
        !(link instanceof HTMLAnchorElement) ||
        link.hasAttribute('download') ||
        (link.target && link.target !== '_self') ||
        link.origin !== location.origin ||
        (link.hash &&
            link.pathname === location.pathname &&
            link.search === location.search)
    )
        return;
    event.preventDefault();
    event.stopPropagation();
    const current = ++navigation;
    const destination = link.href;
    void saveEditors(document).then((ok) => {
        // Replay the original action, preserving router, peek and comment
        // protections. Do not follow a link replaced during revalidation.
        if (
            ok &&
            current === navigation &&
            link.isConnected &&
            link.href === destination
        )
            link.click();
    });
}
