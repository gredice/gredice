import {
    PublicChromeProvider,
    PublicFooter,
    publicEnvironmentPaintStorageKey,
} from '@gredice/ui/PublicChrome';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, userEvent, within } from 'storybook/test';

// 13:00 and 23:00 in Zagreb, the dates the www footer tests use.
const dayInZagreb = '2026-08-24T11:00:00Z';
const nightInZagreb = '2026-08-24T21:00:00Z';

const storyEndpointRoot = '/storybook/public-footer';
const storyApiBasePath = `${storyEndpointRoot}/api/gredice`;
const storyWeather = {
    cloudy: 0.1,
    foggy: 0,
    rainy: 0,
    snowy: 0,
    thundery: 0,
};

// The provider caches the debug flag by URL in a shared query client, so each
// flag value gets its own path.
function environmentDebugApiPath(enabled: boolean) {
    return `${storyEndpointRoot}/public-environment/debug/${enabled ? 'on' : 'off'}`;
}

// The provider fetches the debug flag, the sky weather and the signed-in user.
function mockPublicChromeRequests() {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input, init) => {
        const { pathname } = new URL(
            input instanceof Request ? input.url : input,
            window.location.href,
        );
        if (!pathname.startsWith(`${storyEndpointRoot}/`)) {
            return originalFetch(input, init);
        }
        if (pathname.endsWith('/api/data/weather/sky')) {
            return Response.json(storyWeather);
        }
        if (pathname.endsWith('/api/auth/current-claims')) {
            return Response.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (pathname.includes('/public-environment/debug/')) {
            return Response.json({ enabled: pathname.endsWith('/on') });
        }
        return Response.json({ error: 'Not found' }, { status: 404 });
    };
    return () => {
        globalThis.fetch = originalFetch;
    };
}

// Pins `new Date()`, which drives the sky phase, the theme and the copyright
// year. Date.now stays real so timers and hot reload keep working.
function pinNewDate(isoTime: string) {
    const RealDate = globalThis.Date;
    const pinnedTime = RealDate.parse(isoTime);
    globalThis.Date = new Proxy(RealDate, {
        construct: (target, args, newTarget) =>
            Reflect.construct(
                target,
                args.length > 0 ? args : [pinnedTime],
                newTarget,
            ),
    });
    return () => {
        globalThis.Date = RealDate;
    };
}

// The provider sets the theme on <html>. Put it back so later stories in the
// same frame start from the Storybook defaults.
function preserveDocumentTheme() {
    const root = document.documentElement;
    const className = root.className;
    const colorScheme = root.style.colorScheme;
    return () => {
        root.className = className;
        root.style.colorScheme = colorScheme;
    };
}

// The provider and next-themes keep the theme, winter mode and last sky in
// localStorage. On the docs page every story has its own frame, the frames
// share localStorage, and next-themes follows writes from other frames, so the
// day and night stories would keep repainting each other. Frames that the docs
// page removes never run their cleanup either. Keep these keys in memory for
// the story, so it starts clean and never writes the shared storage.
const publicChromeStorageKeys = new Set([
    'theme',
    'gredice-winter-mode',
    publicEnvironmentPaintStorageKey,
]);

function isolatePublicChromeStorage() {
    const storage = window.localStorage;
    const memory = new Map<string, string>();
    const { getItem, setItem, removeItem } = Storage.prototype;
    const isIsolated = (target: Storage, key: string) =>
        target === storage && publicChromeStorageKeys.has(key);
    Storage.prototype.getItem = function (this: Storage, key: string) {
        return isIsolated(this, key)
            ? (memory.get(key) ?? null)
            : getItem.call(this, key);
    };
    Storage.prototype.setItem = function (
        this: Storage,
        key: string,
        value: string,
    ) {
        if (isIsolated(this, key)) {
            memory.set(key, String(value));
        } else {
            setItem.call(this, key, value);
        }
    };
    Storage.prototype.removeItem = function (this: Storage, key: string) {
        if (isIsolated(this, key)) {
            memory.delete(key);
        } else {
            removeItem.call(this, key);
        }
    };
    return () => {
        Storage.prototype.getItem = getItem;
        Storage.prototype.setItem = setItem;
        Storage.prototype.removeItem = removeItem;
    };
}

const meta = {
    title: 'packages/ui/Public Chrome/PublicFooter',
    component: PublicFooter,
    tags: ['autodocs'],
    args: { linkMode: 'relative' },
    argTypes: {
        linkMode: {
            control: 'inline-radio',
            options: ['relative', 'www-origin'],
            description:
                '`relative` uses main-site paths. `www-origin` keeps News links in the News router and prefixes main-site paths with the www origin.',
        },
    },
    parameters: {
        layout: 'fullscreen',
        publicFooterClock: dayInZagreb,
        publicFooterDebug: false,
        docs: {
            // The provider paints <html> and the stories pin the clock, so
            // each story needs its own frame.
            story: { inline: false, height: '960px' },
            description: {
                component:
                    'The shared footer of the public www and News sites. It renders the CMS Footer1 section with four link groups (Ponuda, Vrtlarski vodič, Zajednica i nagrade, Gredice), the Gredice logotype, social links, and a row with the Croatian and EU flags and the copyright, followed by the garden landscape for the current time of day. It must sit inside PublicChromeProvider: the provider follows the Zagreb sun to pick the light or dark theme and the garden phase, and when the environment debug flag is on the footer adds time and weather controls above the social links. These stories pin the clock to 24 August 2026, mock the provider requests and, like www and News, give muted footer text the foreground colour.',
            },
        },
    },
    beforeEach: ({ parameters }) => {
        const restoreDocument = preserveDocumentTheme();
        const restoreStorage = isolatePublicChromeStorage();
        const restoreFetch = mockPublicChromeRequests();
        const restoreDate = pinNewDate(
            typeof parameters.publicFooterClock === 'string'
                ? parameters.publicFooterClock
                : dayInZagreb,
        );
        return () => {
            restoreDate();
            restoreFetch();
            restoreStorage();
            restoreDocument();
        };
    },
    decorators: [
        (Story, { parameters }) => (
            // `isolate` lets the provider's fixed sky paint above the
            // Storybook background, as it does behind the www page.
            <div className="isolate [&_.site-footer_.text-muted-foreground]:text-foreground [&_.site-footer_.text-tertiary-foreground]:text-foreground">
                <PublicChromeProvider
                    apiBasePath={storyApiBasePath}
                    environmentDebugApiPath={environmentDebugApiPath(
                        parameters.publicFooterDebug === true,
                    )}
                >
                    <Story />
                </PublicChromeProvider>
            </div>
        ),
    ],
} satisfies Meta<typeof PublicFooter>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
    parameters: {
        docs: {
            description: {
                story: 'The www footer at 13:00 in Zagreb: light theme, four link groups in columns and the day garden.',
            },
        },
    },
};

export const Mobile: Story = {
    play: async ({ canvasElement }) => {
        await expect(
            within(canvasElement).getByRole('link', {
                name: 'Savjeti i planovi sadnje',
            }),
        ).toHaveAttribute('href', '/savjeti');
    },
    globals: { viewport: { value: 'mobile1', isRotated: false } },
    decorators: [
        (Story) => (
            <div className="mx-auto max-w-[375px]">
                <Story />
            </div>
        ),
    ],
    parameters: {
        docs: {
            description: {
                story: 'On a phone the link groups stack in one column, and the logotype, social links, origin and copyright center above the garden.',
            },
        },
    },
};

export const Dark: Story = {
    parameters: {
        publicFooterClock: nightInZagreb,
        docs: {
            description: {
                story: 'At 23:00 in Zagreb the provider switches the page to the dark theme and the footer shows the night garden.',
            },
        },
    },
};

export const NewsSite: Story = {
    args: { linkMode: 'www-origin' },
    parameters: {
        docs: {
            description: {
                story: 'Novosti and Što je novo use the News router. Other site links open the main website, and external links keep their original destinations.',
            },
        },
    },
};

export const DebugControls: Story = {
    parameters: {
        publicFooterDebug: true,
        docs: {
            description: {
                story: 'With the environment debug flag on, the footer shows the "Debug prikaza" panel above the social links to fix the time of day and the weather.',
            },
        },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(await canvas.findByText('Debug prikaza'));
        await expect(canvas.getByLabelText('Vremenski uvjeti')).toBeVisible();
    },
};
