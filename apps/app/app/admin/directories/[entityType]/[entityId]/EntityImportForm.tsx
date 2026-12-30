import { Input } from '@gredice/ui/Input';
import { SubmitButton } from '../../../../../components/shared/SubmitButton';

export function EntityImportForm({
    importAction,
    isImporting,
}: {
    importAction: (formData: FormData) => void;
    isImporting: boolean;
}) {
    return (
        <form action={importAction} className="space-y-3">
            <Input
                type="file"
                name="entityJson"
                accept="application/json"
                aria-label="JSON datoteka"
                required
            />
            <SubmitButton
                className="w-full justify-center"
                loading={isImporting}
                pendingLabel="Uvoz…"
            >
                Uvezi
            </SubmitButton>
        </form>
    );
}
