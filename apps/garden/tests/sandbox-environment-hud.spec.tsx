import { expect, test } from '@playwright/experimental-ct-react';
import { selectCalendarDate } from './calendarDatePickerTestUtils';
import {
    SandboxEnvironmentHudStory,
    SandboxEnvironmentResetStory,
} from './SandboxEnvironmentHudStory';

test('sandbox environment HUD applies weather presets', async ({
    mount,
    page,
}) => {
    await mount(<SandboxEnvironmentHudStory />);

    await page.getByTitle('Uvjeti u vrtu').click();
    await expect(page.getByRole('slider', { name: 'Kiša' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Snijeg' }).click();

    await expect(page.getByTestId('sandbox-weather-value')).toContainText(
        '"snowy":1',
    );
    await expect(page.getByTestId('sandbox-weather-value')).toContainText(
        '"snowAccumulation":30',
    );

    await expect(page.getByRole('slider', { name: 'Kiša' })).toHaveCount(0);
    // The sliders unfold: the fold's own rows ease open instead of the
    // pop-up's height jumping.
    const fold = page.locator('[data-collapse-state]');
    await expect(fold).toHaveAttribute('data-collapse-state', 'closed');
    const foldTransitions = fold.evaluate(
        (element) =>
            new Promise<string[]>((resolve) => {
                const started: string[] = [];
                element.addEventListener('transitionrun', (event) => {
                    if (
                        event instanceof TransitionEvent &&
                        event.target === element
                    ) {
                        started.push(event.propertyName);
                    }
                });
                // Every transition a change starts runs in the same frame.
                element.addEventListener(
                    'transitionrun',
                    () =>
                        requestAnimationFrame(() =>
                            requestAnimationFrame(() => resolve(started)),
                        ),
                    { once: true },
                );
            }),
    );
    await page.getByRole('button', { name: 'Prilagođeno' }).click();
    await expect(page.getByRole('slider', { name: 'Kiša' })).toBeVisible();
    expect(await foldTransitions).toContain('grid-template-rows');
    await expect(fold).toHaveAttribute('data-collapse-state', 'open');

    // Back on a preset, they fold away and leave the page.
    await page.getByRole('button', { name: 'Vedro' }).click();
    await expect(fold).toHaveAttribute('data-collapse-state', 'closed');
    await expect(fold.locator('input[type="range"]')).toHaveCount(0);
});

test('farm weather starts live and clearing a preview restores live conditions', async ({
    mount,
    page,
}) => {
    await mount(<SandboxEnvironmentHudStory allowLiveWeather />);
    const weather = page.getByTestId('sandbox-weather-value');
    await page.getByTitle('Prikaz vremena').click();
    const live = page.getByRole('button', { name: 'Uživo' });
    await expect(live).toHaveAttribute('aria-pressed', 'true');
    await expect(weather).toHaveText('null');
    await page.getByRole('button', { name: 'Kiša', exact: true }).click();
    await expect(weather).toContainText('"rainy":0.8');
    await expect(live).toHaveAttribute('aria-pressed', 'false');
    await live.click();
    await expect(weather).toHaveText('null');
    await expect(live).toHaveAttribute('aria-pressed', 'true');
});

test('sandbox environment HUD can scrub time and change date', async ({
    mount,
    page,
}) => {
    await mount(<SandboxEnvironmentHudStory />);

    const initialTimeOfDay = await page
        .getByTestId('sandbox-timeofday-value')
        .textContent();

    await page.getByTitle('Doba dana').click();

    const visualization = page.locator('[data-sandbox-time-visualization]');
    await expect(visualization).toBeVisible();

    const box = await visualization.boundingBox();
    expect(box).not.toBeNull();
    if (!box) {
        return;
    }

    await page.mouse.move(box.x + box.width * 0.84, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.up();

    await expect
        .poll(() => page.getByTestId('sandbox-timeofday-value').textContent())
        .not.toBe(initialTimeOfDay);

    await selectCalendarDate({
        date: '2026-12-21',
        monthOffset: 6,
        page,
        trigger: page.getByTitle('Promijeni datum'),
    });
    await expect(page.getByTestId('sandbox-date-value')).toHaveText(
        '2026-12-21',
    );
});

test('switching from sandbox to a normal garden clears environment overrides after loading', async ({
    mount,
    page,
}) => {
    await mount(<SandboxEnvironmentResetStory />);

    await expect(page.getByTestId('garden-mode-value')).toHaveText('sandbox');
    await expect(page.getByTestId('sandbox-time-value')).toHaveText('22:00');
    await expect(page.getByTestId('sandbox-weather-value')).toContainText(
        '"rainy":1',
    );

    await page.getByTestId('select-normal-garden').click();

    await expect(page.getByTestId('garden-mode-value')).toHaveText('loading');
    await expect(page.getByTestId('sandbox-weather-value')).toContainText(
        '"rainy":1',
    );

    await expect(page.getByTestId('garden-mode-value')).toHaveText('normal');
    await expect(page.getByTestId('sandbox-time-value')).toHaveText('');
    await expect(page.getByTestId('sandbox-weather-value')).toHaveText('null');
});
