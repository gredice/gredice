import { getBrowserGrediceAppOrigin } from '@gredice/client';
import { croatianPlural } from '@gredice/js/i18n';
import { Alert } from '@gredice/ui/Alert';
import { Button } from '@gredice/ui/Button';
import { Success, Warning } from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import { FarmTodayRefreshButton } from './FarmTodayRefreshButton';
import type { FarmTodayWorkState } from './farmTodayModel';

type FarmTodayAvailableStatePanelProps = {
    completed: number;
    dateKey: string;
    pendingVerification: number;
    workState: FarmTodayWorkState;
};

export function FarmTodayUnavailableState() {
    return (
        <Alert
            className="items-start rounded-2xl"
            color="danger"
            startDecorator={<Warning aria-hidden className="size-5" />}
        >
            <Stack spacing={3}>
                <div>
                    <h2 className="farm-section-title">
                        Današnji zadaci se trenutno ne mogu učitati
                    </h2>
                    <p className="mt-1 text-sm">
                        Osvježi prikaz ili otvori cijeli raspored dok ponovno
                        uspostavljamo vezu.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <FarmTodayRefreshButton />
                    <Button
                        className="rounded-xl"
                        data-farm-analytics="navigation"
                        data-farm-navigation-destination="schedule"
                        data-farm-navigation-source="today_tools"
                        href="/schedule"
                        size="lg"
                        variant="outlined"
                    >
                        Otvori raspored
                    </Button>
                </div>
            </Stack>
        </Alert>
    );
}

export function FarmTodayNoFarmState() {
    return (
        <section className="farm-panel p-4 [&_p]:text-muted-foreground">
            <Stack spacing={3}>
                <div>
                    <h2 className="farm-section-title">
                        Nemaš dodijeljenu farmu
                    </h2>
                    <p className="mt-1 text-sm">
                        Kontaktiraj administratora kako bi te dodijelio farmi.
                    </p>
                </div>
                <Button
                    className="w-fit rounded-xl"
                    data-farm-analytics="navigation"
                    data-farm-navigation-destination="settings"
                    data-farm-navigation-source="today_tools"
                    href="/settings"
                    size="lg"
                    variant="outlined"
                >
                    Provjeri profil
                </Button>
                <Button
                    className="w-fit rounded-xl"
                    navigation="document"
                    href={new URL(
                        '/kontakt',
                        getBrowserGrediceAppOrigin('www'),
                    ).toString()}
                    variant="plain"
                    size="lg"
                >
                    Kontaktiraj podršku
                </Button>
            </Stack>
        </section>
    );
}

export function FarmTodayAvailableStatePanel({
    completed,
    dateKey,
    pendingVerification,
    workState,
}: FarmTodayAvailableStatePanelProps) {
    const scheduleHref = `/schedule?date=${dateKey}`;

    if (workState === 'hasWork') {
        return (
            <section className="farm-panel p-4 [&_p]:text-muted-foreground">
                <Stack spacing={3}>
                    <div>
                        <h2 className="farm-section-title">
                            Nema zadataka za dovršavanje
                        </h2>
                        <p className="mt-1 text-sm">
                            {pendingVerification > 0
                                ? `${pendingVerification} ${croatianPlural(pendingVerification, { one: 'zadatak čeka potvrdu.', few: 'zadatka čekaju potvrdu.', many: 'zadataka čeka potvrdu.' })}`
                                : 'Provjeri cijeli raspored za dodatne detalje.'}
                        </p>
                    </div>
                    <Button
                        className="w-fit rounded-xl"
                        data-farm-analytics="navigation"
                        data-farm-navigation-destination="schedule"
                        data-farm-navigation-source="today_tools"
                        href={scheduleHref}
                        size="lg"
                        variant="outlined"
                    >
                        Provjeri raspored
                    </Button>
                </Stack>
            </section>
        );
    }

    if (workState === 'incomplete') {
        return (
            <Alert
                className="items-start rounded-2xl"
                color="warning"
                startDecorator={<Warning aria-hidden className="size-5" />}
            >
                <Stack spacing={3}>
                    <div>
                        <h2 className="farm-section-title">
                            Nisu dostupni svi današnji zadaci
                        </h2>
                        <p className="mt-1 text-sm">
                            Osvježi prikaz za potpuni popis zadataka.
                        </p>
                    </div>
                    <FarmTodayRefreshButton />
                </Stack>
            </Alert>
        );
    }

    const content = {
        allDone: {
            description:
                completed > 0
                    ? `${croatianPlural(completed, { one: 'Potvrđen je', few: 'Potvrđena su', many: 'Potvrđeno je' })} ${completed} ${croatianPlural(completed, { one: 'zadatak', few: 'zadatka', many: 'zadataka' })}.`
                    : 'Za danas nema preostalih zadataka.',
            icon: (
                <Success
                    aria-hidden
                    className="size-5 shrink-0 text-green-700 dark:text-green-300"
                />
            ),
            title: 'Današnji posao je gotov',
        },
        empty: {
            description: 'Provjeri raspored za drugi dan.',
            icon: null,
            title: 'Danas nema planiranih zadataka',
        },
        noAssignedWork: {
            description:
                'Na farmi postoji planirani posao, ali zadaci su trenutačno dodijeljeni drugim članovima.',
            icon: null,
            title: 'Nema zadataka dodijeljenih tebi',
        },
    }[workState];

    return (
        <section className="farm-panel p-4 [&_p]:text-muted-foreground">
            <Stack spacing={3}>
                <div className="flex items-start gap-2">
                    {content.icon}
                    <div className="min-w-0">
                        <h2 className="farm-section-title">{content.title}</h2>
                        <p className="mt-1 text-sm">{content.description}</p>
                    </div>
                </div>
                <Button
                    className="w-fit rounded-xl"
                    data-farm-analytics="navigation"
                    data-farm-navigation-destination="schedule"
                    data-farm-navigation-source="today_tools"
                    href={scheduleHref}
                    size="lg"
                    variant="outlined"
                >
                    {workState === 'noAssignedWork'
                        ? 'Otvori cijeli raspored'
                        : 'Otvori raspored'}
                </Button>
            </Stack>
        </section>
    );
}
