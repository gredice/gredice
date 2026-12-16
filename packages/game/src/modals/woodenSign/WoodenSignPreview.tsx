import { WoodenSign } from './WoodenSign';
import { WoodenSignTextarea } from './WoodenSignTextarea';

/** The sign with its inscription, edited in place. */
export function WoodenSignPreview({
    onCancel,
    onChange,
    saving,
    value,
}: {
    onCancel: () => void;
    onChange: (value: string) => void;
    saving: boolean;
    value: string;
}) {
    return (
        <WoodenSign onCancel={onCancel} saveState={saving ? 'saving' : 'ready'}>
            <WoodenSignTextarea
                onChange={onChange}
                readOnly={saving}
                value={value}
            />
        </WoodenSign>
    );
}
