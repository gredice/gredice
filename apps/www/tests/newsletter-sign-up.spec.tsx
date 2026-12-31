import { NewsletterSignUp } from '../app/NewsletterSignUp';
import { expect, test } from './component-fixtures';

// The shared button sends a form only when it is typed as submit.
test('the newsletter button sends the typed address', async ({
    mount,
    page,
}) => {
    await mount(<NewsletterSignUp />);

    await page
        .getByLabel('E-mail adresa za newsletter')
        .fill('vrtlar@example.com');
    await page.getByRole('button', { name: 'Prijavi se' }).click();

    await expect(page.getByText('Uspješna prijava.')).toBeVisible();
});
