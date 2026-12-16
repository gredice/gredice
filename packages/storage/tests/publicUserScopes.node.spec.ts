import assert from 'node:assert/strict';
import test from 'node:test';
import {
    profileBucket,
    standaloneUserUpdate,
} from '../src/cache/publicUserScopes';

test('only exact parameterized Drizzle user updates can narrow the users fence', () => {
    const metadata = { type: 'update', tables: ['users'] };
    const params = ['Ana', 'user'];
    const sql =
        'update "users" set "display_name" = $1 where "users"."id" = $2';
    assert.deepEqual(standaloneUserUpdate({ sql, params }, metadata), {
        bucket: profileBucket('user'),
    });
    assert.equal(standaloneUserUpdate({ sql, params }), undefined);
    assert.equal(
        standaloneUserUpdate({ sql, params: ['Ana', {}] }, metadata),
        undefined,
    );
    for (const statement of [
        sql.replace('display_name', 'id'),
        sql.replace('display_name', 'is_temporary'),
        sql.replace('display_name', 'unknown_column'),
        sql.replace('$1', 'lower($1)'),
        sql.replace('where', '/* comment */ where'),
        `${sql} or true`,
        `${sql}; delete from users`,
        `with changed as (${sql} returning *) select * from changed`,
    ])
        assert.equal(
            standaloneUserUpdate({ sql: statement, params }, metadata),
            undefined,
            statement,
        );
});
