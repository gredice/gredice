import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import pg from 'pg';
import { createJwt } from '../../lib/auth/auth.ts';

const database = new URL(process.env.POSTGRES_URL);
assert.equal(process.env.TEST_ENV, '1');
assert(['127.0.0.1', 'localhost', '[::1]'].includes(database.hostname));
assert.equal(database.pathname, '/gredice_stack_bench');
const output = process.argv[2];
assert(output, 'Pass a path for the local benchmark credentials file');

const pool = new pg.Pool({ connectionString: database.href });
try {
    await pool.query(`
        INSERT INTO farms (id, name, latitude, longitude, updated_at)
        VALUES (1, 'Garden stack benchmark', 45.9, 16.2, now());
        INSERT INTO entity_types (name, label, updated_at)
        VALUES ('block', 'Block', now());
        INSERT INTO attribute_definitions
            (category, name, entity_type, data_type, label, updated_at)
        VALUES
            ('information', 'name', 'block', 'string', 'Name', now()),
            ('attributes', 'height', 'block', 'number', 'Height', now()),
            ('attributes', 'stackable', 'block', 'boolean', 'Stackable', now()),
            ('attributes', 'spanWidth', 'block', 'number', 'Width', now()),
            ('attributes', 'spanDepth', 'block', 'number', 'Depth', now());
        INSERT INTO entities (id, entity_type, state, published_at, updated_at)
        VALUES (1, 'block', 'published', now(), now()),
               (2, 'block', 'published', now(), now());
        INSERT INTO attribute_values
            (attribute_definition_id, entity_type, entity_id, value, updated_at)
        SELECT definitions.id, 'block', fixture.entity_id, fixture.value, now()
        FROM (VALUES
            (1, 'name', 'Block_Grass'), (1, 'height', '1'),
            (1, 'stackable', 'true'),
            (2, 'name', 'IceCreamCart'), (2, 'height', '1.9'),
            (2, 'stackable', 'false'), (2, 'spanWidth', '3'), (2, 'spanDepth', '2')
        ) AS fixture(entity_id, name, value)
        JOIN attribute_definitions definitions ON definitions.name = fixture.name;

        INSERT INTO users (id, username, role, updated_at)
        SELECT 'bench-user-' || i, 'bench-user-' || i, 'user', now()
        FROM generate_series(1, 10) AS fixture(i);
        INSERT INTO accounts (id, updated_at)
        SELECT 'bench-account-' || i, now() FROM generate_series(1, 10) AS fixture(i);
        INSERT INTO account_users (account_id, user_id, updated_at)
        SELECT 'bench-account-' || i, 'bench-user-' || i, now()
        FROM generate_series(1, 10) AS fixture(i);
        INSERT INTO gardens (id, account_id, farm_id, name, is_public, is_sandbox, updated_at)
        SELECT i, 'bench-account-' || i, 1, 'Benchmark garden ' || i, false, true, now()
        FROM generate_series(1, 10) AS fixture(i);
        INSERT INTO garden_blocks (id, garden_id, name, rotation, updated_at)
        SELECT format('floor-%s-%s-%s', i, x, y), i, 'Block_Grass', 0, now()
        FROM generate_series(1, 10) AS fixture(i)
        CROSS JOIN generate_series(0, 47) AS coordinates_x(x)
        CROSS JOIN generate_series(0, 47) AS coordinates_y(y)
        UNION ALL
        SELECT 'cart-' || i, i, 'IceCreamCart', -1, now() FROM generate_series(1, 10) AS fixture(i)
        UNION ALL
        SELECT 'ridge-' || i, i, 'Block_Grass', 0, now() FROM generate_series(1, 10) AS fixture(i);
        INSERT INTO garden_stacks (garden_id, position_x, position_y, blocks, updated_at)
        SELECT i, x, y,
            array[format('floor-%s-%s-%s', i, x, y)] ||
            CASE WHEN x = 1 AND y = 1 THEN array['cart-' || i]
                 WHEN x = 8 AND y = 8 THEN array['ridge-' || i]
                 ELSE '{}'::text[] END,
            now()
        FROM generate_series(1, 10) AS fixture(i)
        CROSS JOIN generate_series(0, 47) AS coordinates_x(x)
        CROSS JOIN generate_series(0, 47) AS coordinates_y(y);
        SELECT setval(pg_get_serial_sequence('farms', 'id'), (SELECT max(id) FROM farms));
        SELECT setval(pg_get_serial_sequence('entities', 'id'), (SELECT max(id) FROM entities));
        SELECT setval(pg_get_serial_sequence('gardens', 'id'), (SELECT max(id) FROM gardens));
    `);
    const gardens = await Promise.all(
        Array.from({ length: 10 }, async (_, offset) => {
            const id = offset + 1;
            return { id, token: await createJwt(`bench-user-${id}`, '2h') };
        }),
    );
    await writeFile(output, JSON.stringify(gardens), {
        mode: 0o600,
        flag: 'wx',
    });
    console.log(`Seeded ${gardens.length} independent 2,304-stack gardens.`);
} finally {
    await pool.end();
}
