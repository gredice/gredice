import { cx } from '@gredice/ui/utils';

export function EmailPreviewFrame({
    documentHtml,
    className,
}: {
    documentHtml: string;
    className?: string;
}) {
    return (
        <iframe
            title="Pregled emaila"
            sandbox=""
            referrerPolicy="no-referrer"
            srcDoc={documentHtml}
            className={cx(
                'block h-[clamp(18rem,51dvh,42rem)] w-full rounded-md border bg-white',
                className,
            )}
        />
    );
}
