'use client';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { SelectItems } from '@gredice/ui/SelectItems';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { addKnowledgeSection, changeAccess } from './actions';

export function SectionSettings({
    sectionId,
    members,
}: {
    sectionId: string;
    members?: {
        userName: string;
        userId: string;
        access: 'reader' | 'editor';
    }[];
}) {
    const router = useRouter();
    const [role, setRole] = useState<'reader' | 'editor'>('reader');
    const [pending, start] = useTransition();
    const [message, setMessage] = useState('');
    function run(action: () => Promise<string>) {
        start(async () => {
            try {
                setMessage(await action());
                router.refresh();
            } catch {
                setMessage('Spremanje nije uspjelo.');
            }
        });
    }
    function grant(id: string, access: 'reader' | 'editor' | 'remove') {
        run(async () => {
            const result = await changeAccess(sectionId, id, access);
            return result.ok ? 'Pristup je ažuriran.' : result.error;
        });
    }
    return (
        <div className="space-y-6">
            {members && (
                <section className="space-y-3">
                    <h2 className="font-semibold">Pristup prostoru</h2>
                    <p className="text-sm text-muted-foreground">
                        Pristup obuhvaća sve stranice i datoteke u prostoru.
                        Korisnicima pošaljite poveznicu /knowledge.
                    </p>
                    <form
                        className="flex flex-wrap items-end gap-2"
                        onSubmit={(event) => {
                            event.preventDefault();
                            grant(
                                String(
                                    new FormData(event.currentTarget).get(
                                        'userId',
                                    ) ?? '',
                                ).trim(),
                                role,
                            );
                        }}
                    >
                        <Input label="ID korisnika" name="userId" required />
                        <SelectItems
                            label="Prava"
                            value={role}
                            items={[
                                { value: 'reader', label: 'Čitanje' },
                                { value: 'editor', label: 'Uređivanje' },
                            ]}
                            onValueChange={(r) =>
                                setRole(r === 'editor' ? 'editor' : 'reader')
                            }
                        />
                        <Button disabled={pending} type="submit">
                            Dodijeli pristup
                        </Button>
                    </form>
                    <ul className="divide-y">
                        {members.map((m) => (
                            <li
                                key={m.userId}
                                className="flex flex-wrap items-center gap-3 py-2 text-sm"
                            >
                                <span className="break-all">{m.userName}</span>
                                <span>
                                    {m.access === 'editor'
                                        ? 'Uređivanje'
                                        : 'Čitanje'}
                                </span>
                                <Button
                                    variant="outlined"
                                    disabled={pending}
                                    onClick={() => grant(m.userId, 'remove')}
                                >
                                    Ukloni pristup
                                </Button>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            <form
                className="space-y-3 border-t pt-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    run(async () => {
                        const result = await addKnowledgeSection(
                            String(data.get('name') || ''),
                            data.has('restricted'),
                        );
                        if (!result.ok) return result.error;
                        router.push(
                            `/admin/knowledge?section=${result.item.id}`,
                        );
                        return '';
                    });
                }}
            >
                <h2 className="font-semibold">Novi prostor</h2>
                <Input
                    required
                    label="Naziv prostora"
                    name="name"
                    maxLength={150}
                />
                <label className="flex items-start gap-2 text-sm">
                    <input
                        type="checkbox"
                        className="mt-1"
                        name="restricted"
                        defaultChecked
                    />
                    Ograniči pristup na vlasnika i dodane korisnike. Inače svi
                    administratori mogu uređivati sadržaj.
                </label>
                <Button disabled={pending} type="submit">
                    Izradi prostor
                </Button>
            </form>
            {message && (
                <p role="status" className="text-sm">
                    {message}
                </p>
            )}
        </div>
    );
}
