import { IconButton } from '@gredice/ui/IconButton';
import { Clear, File as FileIcon } from '@gredice/ui/icons';
import { Progress } from '@gredice/ui/Progress';
import { formatEmailAttachmentSize } from '../emails/emailPresentation';
import { MAX_ATTACHMENT_BYTES } from './emailForm';

export function EmailAttachments({
    files,
    onRemove,
}: {
    files: File[];
    onRemove: (index: number) => void;
}) {
    const total = files.reduce((sum, file) => sum + file.size, 0);
    if (!files.length) return null;
    return (
        <div className="space-y-2 pb-3">
            <ul aria-label="Prilozi" className="flex flex-wrap gap-2">
                {files.map((file, index) => (
                    <li
                        // biome-ignore lint/suspicious/noArrayIndexKey: An attachment can share a filename.
                        key={file.name + index}
                        className="flex max-w-full items-center gap-2 rounded-lg border pl-2.5 text-sm"
                    >
                        <FileIcon className="size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 truncate" title={file.name}>
                            {file.name}
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                            {formatEmailAttachmentSize(file.size)}
                        </span>
                        <IconButton
                            title="Ukloni prilog"
                            aria-label={`Ukloni prilog ${file.name}`}
                            type="button"
                            size="sm"
                            onClick={() => onRemove(index)}
                        >
                            <Clear className="size-4" />
                        </IconButton>
                    </li>
                ))}
            </ul>
            <div className="flex items-center gap-2 text-xs tabular-nums text-muted-foreground">
                <Progress
                    aria-label="Veličina priloga"
                    value={(100 * total) / MAX_ATTACHMENT_BYTES}
                    className="h-1 w-20"
                />
                {formatEmailAttachmentSize(total)} /{' '}
                {formatEmailAttachmentSize(MAX_ATTACHMENT_BYTES)}
            </div>
        </div>
    );
}
