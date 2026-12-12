import 'server-only';
import {
    and,
    desc,
    eq,
    exists,
    gte,
    inArray,
    lte,
    not,
    notInArray,
} from 'drizzle-orm';
import { accounts, accountUsers, events } from '../schema';
import { storage } from '../storage';
import { knownEventTypes } from './eventsRepo';

type Selection = { values: string[]; excluded: boolean };

/** Account membership is a predicate, never a join that multiplies ledger rows. */
export async function getAdminSunflowerEvents({
    fromDate,
    toDate,
    account,
    member,
}: {
    fromDate?: Date;
    toDate?: Date;
    account: Selection;
    member: Selection;
}) {
    const db = storage();
    const membership = exists(
        db
            .select({ id: accountUsers.id })
            .from(accountUsers)
            .where(
                and(
                    eq(accountUsers.accountId, events.aggregateId),
                    inArray(accountUsers.userId, member.values),
                ),
            ),
    );
    const rows = await db
        .select({
            id: events.id,
            aggregateId: events.aggregateId,
            createdAt: events.createdAt,
            type: events.type,
            data: events.data,
        })
        .from(events)
        .innerJoin(accounts, eq(accounts.id, events.aggregateId))
        .where(
            and(
                inArray(events.type, [
                    knownEventTypes.accounts.earnSunflowers,
                    knownEventTypes.accounts.spendSunflowers,
                ]),
                fromDate ? gte(events.createdAt, fromDate) : undefined,
                toDate ? lte(events.createdAt, toDate) : undefined,
                account.values.length
                    ? (account.excluded ? notInArray : inArray)(
                          events.aggregateId,
                          account.values,
                      )
                    : undefined,
                member.values.length
                    ? member.excluded
                        ? not(membership)
                        : membership
                    : undefined,
            ),
        )
        .orderBy(desc(events.createdAt), desc(events.id));

    const ids = [...new Set(rows.map(({ aggregateId }) => aggregateId))];
    const visibleAccounts = ids.length
        ? await db.query.accounts.findMany({
              columns: { id: true },
              where: inArray(accounts.id, ids),
              with: {
                  accountUsers: {
                      columns: {},
                      with: {
                          user: {
                              columns: {
                                  id: true,
                                  displayName: true,
                                  userName: true,
                              },
                          },
                      },
                  },
              },
          })
        : [];
    const byId = new Map(visibleAccounts.map((row) => [row.id, row]));
    return rows.map((row) => ({ ...row, account: byId.get(row.aggregateId) }));
}
