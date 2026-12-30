import { GamePlantDiseaseIcon } from '@gredice/ui/GameIcons';
import { PlantHealthIssueDirectory } from '../components/plant-health/PlantHealthIssueDirectory';
import type { PlantHealthIssueData } from '../components/plant-health/plantHealthIssueContent';
import { DirectoryHeader } from '../components/shared/DirectoryHeader';
import { expect, test } from './component-fixtures';

const issue: PlantHealthIssueData = {
    id: 1,
    entityType: { id: 21, name: 'plantDisease', label: 'Bolesti biljaka' },
    slug: 'pjegavost',
    information: {
        name: 'Pjegavost',
        label: 'Bakterijska pjegavost rajčice i paprike',
        shortDescription: 'Opis bolesti',
    },
    symptoms: { symptoms: 'Pjege' },
    conditions: { favorableConditions: '' },
    relationships: {
        affectedPlants: [
            { id: 1, slug: 'rajcica', name: 'Rajčica' },
            { id: 2, slug: 'paprika', name: 'Paprika' },
        ],
    },
    operations: {
        prevention: [{ id: 1, slug: 'pregled', name: 'Pregled' }],
    },
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
};

test('a symptom search returns a keyboard-accessible detail link and plant summary', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 750 });
    await mount(
        <PlantHealthIssueDirectory
            issues={[issue]}
            kind="disease"
            search="pjege"
        />,
    );

    const link = page.getByRole('link', { name: /Bakterijska pjegavost/ });
    await expect(link).toHaveAttribute('href', '/bolesti/pjegavost');
    await expect(link).toContainText('Paprika');
    await expect(link).toContainText('1 preporučena radnja');
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
});

test('an empty search result still offers the suggestion action', async ({
    mount,
    page,
}) => {
    await mount(
        <PlantHealthIssueDirectory
            issues={[issue]}
            kind="disease"
            search="nepostojeća"
            suggestion={<button type="button">Predloži bolest</button>}
        />,
    );

    await expect(page.getByRole('link')).toHaveCount(0);
    await expect(page.getByText('Nema zapisa za zadani pojam.')).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Predloži bolest' }),
    ).toBeVisible();
});

for (const width of [320, 768, 1280]) {
    test(`directory controls and artwork fit a long heading at ${width}px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height: 800 });
        await mount(
            <main className="p-4">
                <DirectoryHeader
                    visual={
                        <GamePlantDiseaseIcon
                            aria-hidden
                            className="size-full"
                        />
                    }
                    tagline="Zdravlje biljaka"
                    header={issue.information.label}
                    subHeader="Pronađi bolest prema nazivu, simptomima ili biljci."
                >
                    <input
                        type="search"
                        aria-label="Pretraži"
                        placeholder="Naziv, simptom ili biljka"
                        className="h-10 w-full min-w-60 rounded-md border bg-card px-3"
                    />
                </DirectoryHeader>
            </main>,
        );
        const title = page.getByRole('heading', { level: 1 });
        const control = page.getByRole('searchbox');
        await expect(title).toBeInViewport();
        await expect(control).toBeInViewport();
        await expect(page.locator('main svg')).toBeInViewport();
        const titleBounds = await title.boundingBox();
        const inputBounds = await control.boundingBox();
        if (!titleBounds || !inputBounds)
            throw new Error('Missing header bounds');
        if (width === 1280) {
            expect(inputBounds.x).toBeGreaterThan(
                titleBounds.x + titleBounds.width,
            );
        } else {
            expect(inputBounds.y).toBeGreaterThan(
                titleBounds.y + titleBounds.height,
            );
        }
        expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
    });
}
