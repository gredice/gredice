import { expect, test } from '@playwright/experimental-ct-react';
import { SurveyResponseClient } from '../app/ankete/[assignmentId]/SurveyResponseClient';

const runtime = {
    assignment: {
        id: 'local',
        status: 'pending',
        shared: true,
        context: { monthKey: '2026-11', deliveryCount: 2 },
    },
    survey: { key: 'delivery_satisfaction', title: 'Zadovoljstvo dostavom' },
    version: {
        title: 'Zadovoljstvo dostavom',
        introTitle: 'Kako su prošle dostave?',
        introDescription:
            'Tvoj odgovor vidi tim Gredica i povezan je s tvojim računom.',
    },
    questions: [
        ...[
            'Kako ti se čini kvaliteta povrća?',
            'Kako ocjenjuješ brzinu dostave?',
            'Kako ti se čini komunikacija s našim timom?',
        ].map((title, i) => ({
            id: `score${i}`,
            key: `rating${i}`,
            title,
            sortOrder: i,
            required: false,
            type: 'opinion_scale',
            settings: { type: 'opinion_scale', min: 0, max: 10 },
        })),
        {
            id: 'comment',
            key: 'comment',
            title: 'Što možemo bolje?',
            sortOrder: 4,
            required: false,
            type: 'long_text',
            settings: { type: 'long_text', maxLength: 2000 },
        },
    ],
};

const url = '**/api/gredice/api/surveys/assignments/**';

for (const width of [320, 375, 1024]) {
    test(`scores support touch, keyboard, reset and resubmission at ${width}`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        let starts = 0;
        const submissions: unknown[] = [];
        await page.route(url, (route) => {
            const request = route.request();
            if (request.url().endsWith('/start')) {
                starts++;
                return route.fulfill({ json: {} });
            }
            if (request.url().endsWith('/submit')) {
                submissions.push(request.postDataJSON().answers[0].value);
                return submissions.length === 1
                    ? route.fulfill({ status: 503, json: {} })
                    : route.fulfill({
                          status: 409,
                          json: { ok: false, status: 'already_submitted' },
                      });
            }
            return route.fulfill({ json: runtime });
        });
        const form = await mount(
            <main className="min-h-[100dvh] bg-muted px-4 py-6 sm:px-6">
                <SurveyResponseClient assignmentId="local" />
            </main>,
        );
        const groups = form.getByRole('group');
        const first = groups.first();
        const radios = first.getByRole('radio');
        await expect(radios).toHaveCount(11);
        await expect(form.getByText(/2 dostave/)).toBeVisible();
        expect(starts).toBe(0);
        await radios.first().check();
        await radios.first().press('ArrowRight');
        await expect(radios.nth(1)).toBeChecked();
        await first.getByRole('button', { name: 'Poništi ocjenu' }).click();
        await expect(first.getByRole('radio', { checked: true })).toHaveCount(
            0,
        );
        await radios.first().check();
        await groups.nth(1).getByRole('radio').nth(5).check();
        await groups.nth(2).getByRole('radio').last().check();
        expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        expect(
            (await radios.first().boundingBox())?.width,
        ).toBeGreaterThanOrEqual(44);
        await page.evaluate(() => window.scrollTo(0, 0));

        const submit = form.getByRole('button', {
            name: 'Pošalji odgovor',
        });
        await submit.click();
        await expect(form.getByRole('alert')).toBeVisible();
        await expect(radios.first()).toBeChecked();
        await submit.click();
        await expect(form.getByText('Anketa je već ispunjena')).toBeVisible();
        expect(starts).toBe(1);
        expect(submissions).toEqual([0, 0]);
    });
}

test('removes keyed errors and omits the address when changing to pickup', async ({
    mount,
    page,
}) => {
    const gift = {
        ...runtime,
        survey: { key: 'gift' },
        questions: [
            {
                id: 'method',
                key: 'fulfillment',
                required: true,
                sortOrder: 1,
                title: 'Uručenje',
                type: 'long_text',
                settings: {
                    type: 'long_text',
                    format: 'single_choice',
                    options: ['Dostava', 'Preuzimanje'],
                },
            },
            {
                id: 'where',
                key: 'street',
                required: true,
                sortOrder: 2,
                title: 'Adresa',
                type: 'long_text',
                settings: {
                    type: 'long_text',
                    format: 'street',
                    showWhen: { questionKey: 'fulfillment', equals: 'Dostava' },
                },
            },
        ],
    };
    const submissions: unknown[] = [];
    await page.route(url, (route) => {
        if (route.request().url().endsWith('/submit')) {
            submissions.push(route.request().postDataJSON().answers);
            return submissions.length === 1
                ? route.fulfill({
                      status: 400,
                      json: {
                          ok: false,
                          status: 'invalid',
                          message: 'Provjeri odgovore.',
                          fieldErrors: { street: 'Nedostaje ulica.' },
                      },
                  })
                : route.fulfill({ json: { ok: true } });
        }
        return route.fulfill({ json: gift });
    });
    const form = await mount(<SurveyResponseClient assignmentId="local" />);
    await form.getByRole('radio', { name: 'Dostava' }).check();
    const submit = form.getByRole('button', { name: 'Pošalji odgovor' });
    await submit.click();
    const street = form.getByRole('textbox');
    await expect(street).toBeFocused();
    await street.fill('Primjer 1');
    await expect(form.getByText('Nedostaje ulica.')).toHaveCount(0);
    await form.getByRole('radio', { name: 'Preuzimanje' }).check();
    await expect(street).toHaveCount(0);
    await submit.click();
    await expect(form.getByText('Hvala ti!')).toBeVisible();
    // Focus follows the answer to the thanks that replaced the form.
    await expect(
        form.getByRole('heading', { name: 'Hvala ti!' }),
    ).toBeFocused();
    expect(submissions.at(-1)).toEqual([
        {
            questionId: 'method',
            questionKey: 'fulfillment',
            value: 'Preuzimanje',
        },
    ]);
});

for (const status of ['expired', 'canceled', 'submitted']) {
    test(`an assignment in state ${status} never displays the form`, async ({
        mount,
        page,
    }) => {
        await page.route(url, (route) =>
            route.fulfill({
                json: {
                    ...runtime,
                    assignment: { ...runtime.assignment, status },
                },
            }),
        );
        const component = await mount(
            <SurveyResponseClient assignmentId="local" />,
        );
        await expect(
            component.getByText(
                status === 'submitted'
                    ? 'Anketa je već ispunjena'
                    : 'Anketa više nije aktivna',
            ),
        ).toBeVisible();
        await expect(component.getByRole('radio')).toHaveCount(0);
        // Nothing was just sent, so nothing takes focus.
        await expect(component.getByRole('heading')).not.toBeFocused();
    });
}
