/** Copy of tap-then-confirm placement on phones ("Dodirni pa potvrdi"). */
export const pendingHudPlacementCopy = {
    region: 'Postavljanje predmeta',
    hint: (label: string) => `Povuci ${label} ili dodirni mjesto`,
    blocked: 'Ovdje se ne može postaviti. Dodirni drugo mjesto.',
    handle: (label: string) => `Pomakni ${label}`,
    details: 'Detalji o predmetu',
    moreInformation: 'Više informacija',
    cancel: 'Odustani',
    rotateLeft: 'Okreni predmet lijevo',
    rotateRight: 'Okreni predmet desno',
    confirm: 'Postavi',
    confirming: 'Postavljanje…',
    purchaseFailed:
        'Kupnja nije uspjela. Suncokreti nisu naplaćeni. Pokušaj ponovno.',
    purchaseUnconfirmed:
        'Nismo sigurni je li kupnja prošla. Pokušaj ponovno provjeriti istu kupnju.',
    purchaseSignIn:
        'Nismo sigurni je li kupnja prošla. Prijavi se ponovno pa provjeri istu kupnju.',
    retry: 'Pokušaj ponovno',
    dismiss: 'Zatvori',
};
