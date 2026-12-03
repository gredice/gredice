import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { notificationCenterRoles } from './notificationRouteRoles';

const notificationRoutesSource = readFileSync(
    new URL('../../app/api/_handlers/notificationsRoutes.ts', import.meta.url),
    'utf8',
);

function routeBlock(method: string, path: string) {
    const marker = new RegExp(
        `^\\s*${method}\\w+:\\s*route\\(\\s*'${path}',`,
        'mu',
    );
    const found = marker.exec(notificationRoutesSource);
    assert.ok(found, `Missing ${method.toUpperCase()} ${path}`);
    const block = notificationRoutesSource.slice(found.index);
    const next = block
        .slice(found[0].length)
        .search(/\n\s*(get|post|put|patch|delete)\w+:\s*route\(/u);
    return block.slice(0, next === -1 ? undefined : found[0].length + next);
}

test('notification center routes allow Farm farmer users', () => {
    assert.deepEqual(notificationCenterRoles, ['user', 'farmer', 'admin']);
});

test('notification self-service routes use notification center roles', () => {
    const selfServiceRoutes = [
        ['get', '/'],
        ['put', '/'],
        ['patch', '/:id'],
        ['get', '/preferences'],
        ['put', '/preferences'],
        ['post', '/devices'],
        ['get', '/devices'],
        ['patch', '/devices/:id'],
        ['delete', '/devices/:id'],
        ['get', '/push-status'],
        ['post', '/events'],
        ['post', '/test'],
    ] as const;

    for (const [method, path] of selfServiceRoutes) {
        assert.match(
            routeBlock(method, path),
            /authValidator\(\[\.\.\.notificationCenterRoles\]\)/,
            `${method.toUpperCase()} ${path} must allow notification center roles`,
        );
    }
});

test('notification campaign routes remain admin-only', () => {
    const campaignRoutes = [
        ['post', '/campaigns/preview'],
        ['post', '/campaigns'],
        ['get', '/campaigns/:id'],
        ['post', '/campaigns/:id/preview'],
        ['post', '/campaigns/:id/enqueue'],
        ['post', '/campaigns/:id/cancel'],
    ] as const;

    for (const [method, path] of campaignRoutes) {
        const block = routeBlock(method, path);
        assert.match(
            block,
            /authValidator\(\['admin'\]\)/,
            `${method.toUpperCase()} ${path} must remain admin-only`,
        );
        assert.doesNotMatch(block, /notificationCenterRoles/);
    }
});

test('notification mutation does not reveal out-of-scope notification IDs', () => {
    const block = routeBlock('patch', '/:id');
    assert.equal(block.match(/Notification not found/g)?.length, 2);
    assert.doesNotMatch(block, /Unauthorized access to notification/);
});

test('bulk notification reads enforce the storage batch limit at the API boundary', () => {
    assert.match(
        routeBlock('put', '/'),
        /\.array\(z\.string\(\)\.min\(1\)\)\s*\.max\(maxNotificationReadBatchSize\)/,
    );
});
