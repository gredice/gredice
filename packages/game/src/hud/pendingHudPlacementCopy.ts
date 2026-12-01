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
} as const;
