export const mainContentId = 'main-content';

/**
 * Place before repeated navigation and give the content target
 * `id={mainContentId}` and `tabIndex={-1}`.
 */
export function SkipLink({
    label = 'Preskoči na glavni sadržaj',
}: {
    label?: string;
}) {
    return (
        <a
            className="not-focus:sr-only fixed top-[calc(0.5rem+env(safe-area-inset-top,0px))] left-[calc(0.5rem+env(safe-area-inset-left,0px))] z-50 rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground focus-visible:ring-4 focus-visible:ring-background"
            href={`#${mainContentId}`}
        >
            {label}
        </a>
    );
}
