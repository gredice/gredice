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

export async function flushKnowledgeDrafts(container: ParentNode = document) {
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

export function hasKnowledgeDraft(container: ParentNode = document) {
    return !!container.querySelector('[data-knowledge-draft]');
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
        !hasKnowledgeDraft()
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
    void flushKnowledgeDrafts().then((ok) => {
        // Replay the original action only if its destination is unchanged.
        if (
            ok &&
            current === navigation &&
            link.isConnected &&
            link.href === destination
        )
            link.click();
    });
}
