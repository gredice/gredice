import { useActionState } from 'react';
import { SubmitButton } from '../components/shared/SubmitButton';
import { UnsavedChangesGuard } from '../components/shared/UnsavedChangesGuard';

export function UnsavedChangesGuardHarness({ fails = false }) {
    const [state, action] = useActionState(
        async (_previous: { success: boolean } | null, formData: FormData) => {
            await new Promise((resolve) => setTimeout(resolve, 50));
            document.title = String(formData.get('name'));
            return { success: !fails };
        },
        null,
    );

    return (
        <main>
            <form action={action}>
                <label>
                    Naziv
                    <input name="name" defaultValue="Sjeme" />
                </label>
                <UnsavedChangesGuard failed={state?.success === false} />
                <SubmitButton>Spremi</SubmitButton>
            </form>
            <a href="/admin/inventory">Odustani</a>
            <a href="#dno">Na dno</a>
            <output>
                {state ? (state.success ? 'spremljeno' : 'neuspjelo') : 'novo'}
            </output>
        </main>
    );
}
