/** Copy of tap-then-confirm placement on phones ("Dodirni pa potvrdi"). */
export const pendingHudPlacementCopy = {
    region: 'Postavljanje predmeta',
    hint: (label: string) => `Povuci ${label} ili dodirni mjesto`,
    blocked: 'Ovdje se ne može postaviti. Dodirni drugo mjesto.',
    handle: (label: string) => `Pomakni ${label}`,
    cancel: 'Odustani',
    rotateLeft: 'Okreni predmet lijevo',
    rotateRight: 'Okreni predmet desno',
    confirm: 'Postavi',
    confirming: 'Postavljanje…',
    purchaseFailed:
        'Kupnja nije uspjela. Suncokreti nisu naplaćeni. Pokušaj ponovno.',
    purchaseUnconfirmed:
        'Kupnja nije potvrđena. Pokušaj ponovno provjeriti istu kupnju.',
    rotationFailed: 'Predmet je kupljen, ali okretanje nije spremljeno.',
    retry: 'Pokušaj ponovno',
    dismiss: 'Zatvori',
};
