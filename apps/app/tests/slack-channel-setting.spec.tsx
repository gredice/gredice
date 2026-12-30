import { expect, test } from '@playwright/experimental-ct-react';
import { SlackChannelSettingForm } from '../app/admin/communication/slack/SlackChannelSettingForm';

test('a double click saves the Slack channel once and shows progress', async ({
    mount,
    page,
}) => {
    await mount(
        <SlackChannelSettingForm
            settingKey="slack.delivery.channel"
            title="Dostave"
            description="Obavijesti o dostavama."
            label="Kanal za dostave"
        />,
    );
    await page.getByLabel('Kanal za dostave').fill('C1234567890');

    await page.getByRole('button', { name: 'Spremi kanal' }).dblclick();
    await expect(
        page.getByRole('button', { name: 'Spremanje…' }),
    ).toBeDisabled();
    await expect(page.getByText('Kanal je spremljen.')).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Spremi kanal' }),
    ).toBeEnabled();
    expect(
        await page.evaluate(
            () => document.documentElement.dataset.savedChannels,
        ),
    ).toBe('["C1234567890"]');
});
