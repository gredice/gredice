import {
    type PlantStatusChangeLike,
    plantCycleHasSprouted,
} from './plantRemovalEligibility';

export const notSproutedRefundMinimumDays = 15;

export function isNotSproutedRefundEligible(
    sowedAt: Date | string | null | undefined,
    changedAt: Date | string,
    hasSprouted = false,
) {
    if (!sowedAt || hasSprouted) return false;
    const elapsed = new Date(changedAt).getTime() - new Date(sowedAt).getTime();
    return elapsed >= notSproutedRefundMinimumDays * 24 * 60 * 60 * 1000;
}

export const notSproutedRefundPolicy =
    'Ako biljka nije proklijala, promijeni stanje u „Nije proklijala” nakon najmanje 15 dana od sijanja. Puni plaćeni iznos sadnje automatski vraćamo na tvoj saldo u suncokretima, jednom po sadnji. Povrat vrijedi samo za sadnje bez evidentiranog klijanja ili kasnije faze razvoja. Za sadnju plaćenu eurima povrat se obračunava po tečaju 1 € = 1.000 🌻. Ako na odabrani datum promjene nije prošlo 15 dana od sijanja, nema povrata. Biljke iz zalihe bez plaćene sadnje nemaju iznos za povrat.';

export function notSproutedRefundConfirmation(
    sowedAt: Date | string | null | undefined,
    changedAt: Date | string,
    hasSprouted = false,
) {
    if (hasSprouted) {
        return 'U povijesti ove sadnje evidentirano je da je biljka već proklijala ili dosegla kasniju fazu razvoja. Ova promjena stanja neće vratiti suncokrete.';
    }
    return isNotSproutedRefundEligible(sowedAt, changedAt, hasSprouted)
        ? 'Prošlo je najmanje 15 dana od sijanja. Puni plaćeni iznos sadnje vratit ćemo na tvoj saldo u suncokretima, ako za ovu sadnju povrat već nije izvršen. Sadnja iz zalihe bez plaćanja nema iznos za povrat.'
        : 'Na odabrani datum nije prošlo najmanje 15 dana od evidentiranog sijanja. Ova promjena stanja neće vratiti suncokrete. Pričekaj najmanje 15 dana od sijanja prije nego što prijaviš da biljka nije proklijala.';
}

export type NotSproutedPlanting = {
    sowedAt?: Date | string | null;
    plantStatus?: string | null;
    /** Without the history an earlier sprout or refund cannot be ruled out. */
    statusChanges?: readonly PlantStatusChangeLike[] | null;
    purchase?:
        | { currency: 'sunflower'; sunflowerAmount: number }
        | { currency: 'eur'; euroAmountCents: number }
        | { currency: 'inventory' }
        | null;
    withoutEconomy?: 'playGarden' | 'noCustomer';
};

function refundFact(
    purchase: NotSproutedPlanting['purchase'],
    condition: string | null,
) {
    if (purchase?.currency === 'inventory') {
        return 'Kupac ne dobiva povrat: biljka je iz zalihe.';
    }

    const sunflowers =
        purchase?.currency === 'eur'
            ? purchase.euroAmountCents * 10
            : purchase?.sunflowerAmount;
    if (sunflowers === 0) {
        return 'Kupac ne dobiva povrat: sadnja nije plaćena.';
    }

    const amount =
        sunflowers === undefined
            ? 'plaćeni iznos u suncokretima (ako je zapisan)'
            : `plaćeni iznos: ${sunflowers.toLocaleString('hr-HR')} 🌻`;
    return condition
        ? `${condition} povrat još nije obrađen, kupac dobiva natrag ${amount}.`
        : `Kupac dobiva natrag ${amount}, najviše jednom po sadnji.`;
}

/**
 * Tells the admin what „Nije proklijala” does before it is saved. The rules
 * are those of settleNotSproutedPlanting in @gredice/storage.
 */
export function notSproutedConsequences(
    planting: NotSproutedPlanting,
    changedAt: Date | string,
) {
    const { sowedAt, statusChanges, purchase, withoutEconomy } = planting;
    if (withoutEconomy) {
        return [
            withoutEconomy === 'playGarden'
                ? 'Vrt za igru: nema povrata, odbitka farmeru ni obavijesti.'
                : 'Gredica nema kupca: nema povrata, odbitka farmeru ni obavijesti.',
        ];
    }

    const notification = 'Kupac će dobiti obavijest.';
    const hasSprouted = plantCycleHasSprouted(planting);
    if (!isNotSproutedRefundEligible(sowedAt, changedAt, hasSprouted)) {
        const reason = hasSprouted
            ? 'već je zapisano da je biljka proklijala'
            : sowedAt
              ? `od sijanja nije prošlo ${notSproutedRefundMinimumDays} punih dana`
              : 'datum sijanja nije zapisan';
        return [
            `Kupac ne dobiva povrat: ${reason}.`,
            'Farmeru se ništa ne oduzima.',
            notification,
        ];
    }

    // The refund and the deduction are made once per planting.
    const condition = !statusChanges
        ? 'Ako biljka prije nije proklijala i'
        : statusChanges.some((change) => change.status === 'notSprouted')
          ? 'Ako'
          : null;
    return [
        refundFact(purchase, condition),
        condition
            ? `${condition} odbitak još nije obrađen, farmeru se oduzima 50 % njegove cijene sijanja.`
            : 'Farmeru se oduzima 50 % njegove cijene sijanja.',
        notification,
        'To se ne može poništiti, ni ako kasnije promijeniš stanje.',
    ];
}
