import assert from 'node:assert/strict';
import test from 'node:test';
import type { Route } from 'next';
import {
    settingsNavPath,
    settingsSectionHref,
    settingsSections,
} from '../../../app/admin/settings/settingsSections';
import { KnownPages } from '../../../src/KnownPages';
import { isAdminChromeHiddenPath } from './adminChromeVisibility';
import {
    type AdminNavLink,
    type AdminNavModule,
    findAdminNavLocation,
    getAdminNavModuleBadge,
    normalizeAdminNavSearch,
    searchAdminNav,
} from './adminNavModel';

test('only CMS preview hides the normal app sidebar and header', () => {
    assert.ok(isAdminChromeHiddenPath('/admin/cms/pages/example/preview'));
    assert.ok(isAdminChromeHiddenPath('/admin/cms/pages/example/preview/'));
    for (const path of [
        '/admin',
        '/admin/projects',
        '/admin/knowledge',
        '/admin/knowledge/page',
        '/admin/knowledge-base',
        '/admin/social-planner',
    ])
        assert.equal(isAdminChromeHiddenPath(path), false);
});

function link(
    href: Route,
    label: string,
    options: Pick<AdminNavLink, 'badge' | 'strictMatch'> = {},
): AdminNavLink {
    return { kind: 'link', href, label, icon: null, ...options };
}

const modules: AdminNavModule[] = [
    {
        key: 'home',
        label: 'Početna',
        icon: null,
        entries: [
            link(KnownPages.Dashboard, 'Početna', { strictMatch: true }),
            {
                kind: 'group',
                key: 'home.pinned',
                label: 'Prikvačeno',
                shortcut: true,
                links: [
                    link(KnownPages.Approvals, 'Odobrenja', { badge: 119 }),
                    link(KnownPages.Directories, 'Zapisi'),
                ],
            },
        ],
    },
    {
        key: 'administration',
        label: 'Administracija',
        icon: null,
        entries: [
            {
                kind: 'group',
                key: 'administration.farms',
                label: 'Farme',
                links: [
                    link(KnownPages.Farms, 'Pregled farmi'),
                    link(KnownPages.FarmerPrices, 'Cijene radnji'),
                ],
            },
        ],
    },
    {
        key: 'management',
        label: 'Upravljanje',
        icon: null,
        entries: [
            link(KnownPages.Schedule, 'Raspored', { badge: 3 }),
            link(KnownPages.Approvals, 'Odobrenja', { badge: 119 }),
            {
                kind: 'group',
                key: 'management.logistics',
                label: 'Logistika',
                links: [
                    link(KnownPages.DeliveryRequests, 'Dostava - Zahtjevi', {
                        badge: 2,
                    }),
                ],
            },
        ],
    },
];

test('normalizes Croatian letters for search', () => {
    assert.equal(normalizeAdminNavSearch(' Đurđica Čćšž '), 'durdica ccsz');
});

test('module badges add up their pages but skip pinned shortcuts', () => {
    assert.equal(getAdminNavModuleBadge(modules[0]), 0);
    assert.equal(getAdminNavModuleBadge(modules[2]), 124);
});

test('a module badge is unavailable when its only possible number failed to load', () => {
    function moduleBadge(
        schedule: AdminNavLink['badge'],
        delivery: AdminNavLink['badge'],
        shortcut = false,
    ) {
        return getAdminNavModuleBadge({
            key: 'management',
            label: 'Upravljanje',
            icon: null,
            entries: [
                link(KnownPages.Schedule, 'Raspored', { badge: schedule }),
                {
                    kind: 'group',
                    key: 'management.logistics',
                    label: 'Logistika',
                    shortcut,
                    links: [
                        link(KnownPages.DeliveryRequests, 'Dostava', {
                            badge: delivery,
                        }),
                    ],
                },
            ],
        });
    }

    assert.equal(moduleBadge(null, 0), null);
    assert.equal(moduleBadge(0, null), null);
    assert.equal(moduleBadge(null, 3), 3);
    assert.equal(moduleBadge(0, undefined), 0);
    assert.equal(moduleBadge(0, null, true), 0);
});

test('locates the module and group of the current page', () => {
    assert.deepEqual(findAdminNavLocation(modules, KnownPages.Dashboard), {
        moduleKey: 'home',
        groupKey: null,
    });
    assert.deepEqual(
        findAdminNavLocation(modules, `${KnownPages.FarmerPrices}/12`),
        { moduleKey: 'administration', groupKey: 'administration.farms' },
    );
    // A pinned page belongs to its own module, not to the home shortcuts.
    assert.deepEqual(findAdminNavLocation(modules, KnownPages.Approvals), {
        moduleKey: 'management',
        groupKey: null,
    });
    // Pages only reachable from a shortcut fall back to the home module.
    assert.deepEqual(findAdminNavLocation(modules, KnownPages.Directories), {
        moduleKey: 'home',
        groupKey: 'home.pinned',
    });
    assert.equal(findAdminNavLocation(modules, '/admin/unlisted'), null);
});

test('maps each settings category to its bookmark and social setup to integrations', () => {
    for (const section of Object.values(settingsSections)) {
        assert.equal(
            settingsNavPath(KnownPages.Settings, section),
            `/admin/settings#${section.id}`,
        );
    }
    assert.equal(
        settingsNavPath(
            KnownPages.SocialIntegrationInstall('reddit'),
            settingsSections.general,
        ),
        settingsSectionHref(settingsSections.integrations),
    );
    assert.equal(
        settingsNavPath(KnownPages.Schedule, settingsSections.dashboard),
        KnownPages.Schedule,
    );
});

test('prefers the most specific matching page', () => {
    const nested: AdminNavModule[] = [
        {
            key: 'systems',
            label: 'Sustavi',
            icon: null,
            entries: [link(KnownPages.Directories, 'Svi zapisi')],
        },
        {
            key: 'records',
            label: 'Zapisi',
            icon: null,
            entries: [link(KnownPages.DirectoriesActivity, 'Aktivnosti')],
        },
    ];

    assert.deepEqual(
        findAdminNavLocation(nested, KnownPages.DirectoriesActivity),
        { moduleKey: 'records', groupKey: null },
    );
    assert.deepEqual(
        findAdminNavLocation(nested, KnownPages.DirectoryEntityType('plants')),
        { moduleKey: 'systems', groupKey: null },
    );
});

test('search matches every word across page, group and module names', () => {
    assert.deepEqual(searchAdminNav(modules, ''), []);
    assert.deepEqual(searchAdminNav(modules, '   '), []);

    const farmPrices = searchAdminNav(modules, 'farme cijene');
    assert.deepEqual(
        farmPrices.map((section) => ({
            heading: section.heading,
            labels: section.links.map((link) => link.label),
        })),
        [{ heading: 'Administracija · Farme', labels: ['Cijene radnji'] }],
    );

    const management = searchAdminNav(modules, 'UPRAVLJANJE');
    assert.deepEqual(
        management.map((section) => section.heading),
        ['Upravljanje', 'Upravljanje · Logistika'],
    );
});

test('search skips pinned shortcuts and repeated pages', () => {
    const approvals = searchAdminNav(modules, 'odobrenja');
    assert.equal(approvals.length, 1);
    assert.equal(approvals[0]?.heading, 'Upravljanje');
    assert.equal(approvals[0]?.links.length, 1);

    assert.deepEqual(searchAdminNav(modules, 'prikvaceno'), []);
});
