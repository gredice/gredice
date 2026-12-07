import type { PropsWithChildren, ReactNode } from 'react';

type WallpaperStudioLayoutProps = PropsWithChildren<{
    /** Page header; it follows the column width through `@container/cms`. */
    header: ReactNode;
    /** Controls shown under the header in the left column. */
    settings?: ReactNode;
}>;

/**
 * Stacks header, settings and preview on small screens. From `lg` the header
 * and settings share the left column and the children (the preview, or the
 * state shown instead of it) take the right one, sticky while there is height.
 */
export function WallpaperStudioLayout({
    children,
    header,
    settings,
}: WallpaperStudioLayoutProps) {
    return (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-x-10 lg:py-12">
            <div className="grid min-w-0 gap-6">
                <div className="@container/cms w-full py-12 md:py-24 lg:py-0">
                    {header}
                </div>
                {settings}
            </div>
            <div className="min-w-0 lg:top-28 lg:[@media(min-height:40rem)]:sticky">
                {children}
            </div>
        </div>
    );
}
