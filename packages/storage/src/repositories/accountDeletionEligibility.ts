import { getAchievementDefinitions } from '@gredice/js/achievements';
import { and, eq, exists, ne, notInArray, or, sql } from 'drizzle-orm';
import {
    accounts,
    events,
    invoices,
    operations,
    shoppingCarts,
    sunflowerLedgerEntries,
    transactions,
} from '../schema';
import { storage } from '../storage';
import {
    type AccountDeletionFenceTransaction,
    AccountNotFoundError,
} from './accountDeletionFenceRepo';
import { hasPendingAdventPhysicalGift } from './adventPhysicalGiftsRepo';
import { knownEventTypes } from './events';
import { hasActiveStripeCheckoutAttemptForAccount } from './stripeCheckoutAttemptRepo';
import { SUNFLOWER_DROP_REASON } from './sunflowerDropsRepo';
import { tutorialChecklistTaskKeys } from './tutorialChecklistRepo';

export class AccountDeletionRequiresReviewError extends Error {
    override readonly name = 'AccountDeletionRequiresReviewError';

    constructor(
        message = 'Prije brisanja računa trebamo provjeriti uplate, narudžbe i moguće povrate. Javi se na kontakt@gredice.com. Račun nije obrisan.',
    ) {
        super(message);
    }
}

export class AccountDeletionScopeChangedError extends AccountDeletionRequiresReviewError {
    constructor() {
        super(
            'Podaci o računu ili vrtovima su se promijenili. Provjeri ih ponovno prije brisanja.',
        );
    }
}

// Free awards are credits in the event stream. Purchases, refunds, spending
// and unrecognized reasons still need review, even when the balance is zero.
function protectedSunflowerEvent(accountId: string) {
    const reason = sql<string>`coalesce(${events.data}->>'reason', '')`;
    const freeCredits = [
        'registration',
        'gift',
        SUNFLOWER_DROP_REASON,
        'tutorial:make-garden-public', // retired tutorial task
        ...tutorialChecklistTaskKeys.map((key) => `tutorial:${key}`),
        ...getAchievementDefinitions().map(({ key }) => `achievement:${key}`),
    ];
    const variableRewards = [
        'daily:[1-7]',
        'birthday:[0-9]{4}',
        'referral:(used|referred):[a-zA-Z0-9_-]+',
        'advent-2025-dan-([1-9]|1[0-9]|2[0-4])',
        'advent:calendar-[0-9]{4}:([1-9]|1[0-9]|2[0-4])',
    ];
    return and(
        eq(events.aggregateId, accountId),
        or(
            eq(events.type, knownEventTypes.accounts.spendSunflowers),
            and(
                eq(events.type, knownEventTypes.accounts.earnSunflowerDrop),
                ne(reason, SUNFLOWER_DROP_REASON),
            ),
            and(
                eq(events.type, knownEventTypes.accounts.earnSunflowers),
                notInArray(reason, freeCredits),
                sql`${reason} !~ ${`^(${variableRewards.join('|')})$`}`,
            ),
        ),
    );
}

/** Read-only preflight. The final deletion repeats these checks under lock. */
export async function assertAccountDeletionEligible(
    accountId: string,
    transaction?: AccountDeletionFenceTransaction,
): Promise<void> {
    if (!transaction) {
        return storage().transaction(async (db) => {
            await assertAccountDeletionEligible(accountId, db);
            // The final path already locks each cart and checks active attempts.
            if (await hasActiveStripeCheckoutAttemptForAccount(accountId, db)) {
                throw new AccountDeletionRequiresReviewError(
                    'Prije brisanja računa dovrši ili otkaži plaćanje u tijeku. Račun nije obrisan.',
                );
            }
        });
    }

    const db = transaction;
    const [history] = await db
        .select({
            ledger: exists(
                db
                    .select({ id: sunflowerLedgerEntries.id })
                    .from(sunflowerLedgerEntries)
                    .where(eq(sunflowerLedgerEntries.accountId, accountId)),
            ),
            invoice: exists(
                db
                    .select({ id: invoices.id })
                    .from(invoices)
                    .where(eq(invoices.accountId, accountId)),
            ),
            payment: exists(
                db
                    .select({ id: transactions.id })
                    .from(transactions)
                    .where(eq(transactions.accountId, accountId)),
            ),
            operation: exists(
                db
                    .select({ id: operations.id })
                    .from(operations)
                    .where(eq(operations.accountId, accountId)),
            ),
            submittedCart: exists(
                db
                    .select({ id: shoppingCarts.id })
                    .from(shoppingCarts)
                    .where(
                        and(
                            eq(shoppingCarts.accountId, accountId),
                            ne(shoppingCarts.status, 'new'),
                        ),
                    ),
            ),
            sunflowerEvent: exists(
                db
                    .select({ id: events.id })
                    .from(events)
                    .where(protectedSunflowerEvent(accountId)),
            ),
        })
        .from(accounts)
        .where(eq(accounts.id, accountId));
    if (!history) {
        throw new AccountNotFoundError(accountId);
    }
    if (Object.values(history).some(Boolean)) {
        throw new AccountDeletionRequiresReviewError();
    }
    if (await hasPendingAdventPhysicalGift(accountId, db)) {
        throw new AccountDeletionRequiresReviewError(
            'Prije brisanja računa s neisporučenim adventskim poklonom javi se na kontakt@gredice.com. Račun nije obrisan.',
        );
    }
}
