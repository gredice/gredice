import { useState } from 'react';
import { SubmitButton } from '../components/shared/SubmitButton';

const wait = () => new Promise((resolve) => setTimeout(resolve, 400));

export function SubmitButtonHarness() {
    const [sent, setSent] = useState<string[]>([]);

    async function save(formData: FormData) {
        const choice = formData.get('choice');
        await wait();
        setSent((current) => [
            ...current,
            typeof choice === 'string' ? choice : 'spremi',
        ]);
    }

    async function remove() {
        await wait();
        setSent((current) => [...current, 'obriši']);
    }

    return (
        <form action={save}>
            <SubmitButton pendingLabel="Odobravanje…" name="choice" value="da">
                Odobri
            </SubmitButton>
            <SubmitButton pendingLabel="Odbijanje…" name="choice" value="ne">
                Odbij
            </SubmitButton>
            <SubmitButton pendingLabel="Brisanje…" formAction={remove}>
                Obriši
            </SubmitButton>
            <output>{sent.join(', ') || 'ništa'}</output>
        </form>
    );
}
