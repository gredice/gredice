import { Button } from '@gredice/ui/Button';
import { Camera, Paperclip } from '@gredice/ui/icons';

export function TaskPhotoButtons({
    disabled,
    onCamera,
    onGallery,
    focusTarget,
}: {
    disabled: boolean;
    onCamera: () => void;
    onGallery: () => void;
    focusTarget?: number;
}) {
    return (
        <div className="grid grid-cols-2 gap-2">
            <Button
                data-operation-draft-focus-target={focusTarget}
                disabled={disabled}
                onClick={onCamera}
                size="lg"
                type="button"
                variant="soft"
                className="min-h-11 rounded-xl px-2 text-sm"
                startDecorator={<Camera className="size-4" aria-hidden />}
                aria-label="Uslikaj fotografiju"
            >
                Uslikaj
            </Button>
            <Button
                disabled={disabled}
                onClick={onGallery}
                size="lg"
                type="button"
                variant="outlined"
                className="min-h-11 rounded-xl px-2 text-sm"
                startDecorator={<Paperclip className="size-4" aria-hidden />}
            >
                Galerija
            </Button>
        </div>
    );
}
