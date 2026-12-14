import type { EmailLogRecipient } from '@gredice/storage';

export function formatEmailRecipient({
    address,
    displayName,
}: EmailLogRecipient) {
    return displayName ? `${displayName} <${address}>` : address;
}

export function formatEmailAttachmentSize(size: number) {
    const unit = size >= 1024 * 1024 ? 'MB' : size >= 1024 ? 'KB' : 'B';
    const bytes = unit === 'MB' ? 1024 * 1024 : unit === 'KB' ? 1024 : 1;
    return `${(size / bytes).toLocaleString('hr-HR', { maximumFractionDigits: 1 })} ${unit}`;
}
