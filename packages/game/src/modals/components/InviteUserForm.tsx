import { type FormEvent, useState } from 'react';
import {
    InvitationError,
    useSendInvitation,
} from '../../hooks/useInvitationMutations';
import { GameInput } from '../../shared-ui/game-pieces/GameInput';
import { GameNotice } from '../../shared-ui/game-pieces/GameNotice';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';

const invitationErrorMessages: Record<string, string> = {
    already_member: 'Korisnik je već član ovog računa.',
    already_invited: 'Pozivnica je već poslana na ovu email adresu.',
    invitation_creation_failed:
        'Nismo uspjeli stvoriti pozivnicu. Pokušaj ponovo za nekoliko minuta.',
    email_send_failed:
        'Pozivnica je stvorena, ali email nije poslan. Pokušaj ponovo za nekoliko minuta.',
};

function getInvitationErrorMessage(err: unknown): string {
    if (err instanceof InvitationError) {
        return (
            invitationErrorMessages[err.code] ??
            'Došlo je do neočekivane greške. Pokušaj ponovo za nekoliko minuta.'
        );
    }
    return 'Došlo je do neočekivane greške. Pokušaj ponovo za nekoliko minuta.';
}

export function InviteUserForm() {
    const [email, setEmail] = useState('');
    const [error, setError] = useState<string | null>(null);
    const sendInvitation = useSendInvitation();

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);

        if (!email.trim()) return;

        try {
            await sendInvitation.mutateAsync(email.trim());
            setEmail('');
        } catch (err) {
            setError(getInvitationErrorMessage(err));
        }
    };

    return (
        <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
            <div className="flex items-end gap-2">
                <GameInput
                    className="flex-1"
                    name="email"
                    type="email"
                    label="Email korisnika"
                    placeholder="email@primjer.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                />
                <GameCandyButton
                    aria-busy={sendInvitation.isPending || undefined}
                    disabled={!email.trim() || sendInvitation.isPending}
                    type="submit"
                >
                    Pozovi
                </GameCandyButton>
            </div>
            {error && (
                <GameNotice role="alert" tone="ripe">
                    {error}
                </GameNotice>
            )}
        </form>
    );
}
