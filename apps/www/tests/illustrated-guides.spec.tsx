import { GuideHighlights } from '../app/[...slug]/guides/GuideHighlights';
import { ZagrebHero } from '../app/[...slug]/guides/ZagrebHero';
import { expect, test } from './component-fixtures';

test('Zagreb keeps the published photo and actions next to the address checker', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const hero = await mount(
        <ZagrebHero
            header="Dostava u Zagrebu"
            tagline="Dostava"
            description="Odaberi što želiš posaditi."
            assetUrl="/assets/faq-categories/harvest.webp"
            assetAlt="Urod iz tvoje gredice"
            ctas={[
                { href: '/biljke', label: 'Biraj biljke' },
                { href: '/dostava', label: 'Pravila dostave', secondary: true },
            ]}
        />,
    );
    await expect(hero.getByRole('heading', { level: 1 })).toHaveAttribute(
        'id',
        'dostava-u-zagrebu',
    );
    await expect(
        hero.getByRole('link', { name: 'Biraj biljke' }),
    ).toHaveAttribute('href', '/biljke');
    await expect(
        hero.getByRole('link', { name: 'Pravila dostave' }),
    ).toHaveAttribute('href', '/dostava');
    await expect(hero.getByLabel('Adresa dostave')).toBeEditable();
    await expect(
        hero.getByRole('img', { name: 'Urod iz tvoje gredice' }),
    ).toHaveAttribute('src', '/assets/faq-categories/harvest.webp');
});

test('a different CMS action set is preserved by the standard renderer', async ({
    mount,
}) => {
    const hero = await mount(
        <ZagrebHero
            header="Dostava u Zagrebu"
            tagline="Dostava"
            ctas={[{ href: '/kontakt', label: 'Kontaktiraj nas' }]}
        />,
    );
    await expect(
        hero.getByRole('link', { name: 'Kontaktiraj nas' }),
    ).toHaveAttribute('href', '/kontakt');
    await expect(hero.getByLabel('Adresa dostave')).toHaveCount(0);
});

test('delivery steps keep editorial order and cross-app article links', async ({
    mount,
}) => {
    const steps = await mount(
        <GuideHighlights
            component="StepList"
            header="Put uroda"
            features={[
                {
                    header: 'Prati kako vrt raste',
                    description: 'Pogledaj fotografije.',
                },
                { header: 'Naruči berbu', description: 'Odaberi biljke.' },
            ]}
            ctas={[{ label: 'Otvori vodič', href: '/novosti/vodic' }]}
        />,
    );
    await expect(steps.getByRole('heading', { level: 3 })).toHaveText([
        'Prati kako vrt raste',
        'Naruči berbu',
    ]);
    await expect(steps.locator('ol > li')).toHaveCount(2);
    await expect(
        steps.getByRole('link', { name: 'Otvori vodič' }),
    ).toHaveAttribute('href', '/novosti/vodic');
});
