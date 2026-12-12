import { Card, CardContent } from '@gredice/ui/Card';
import { Chip } from '@gredice/ui/Chip';
import { Truck } from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { LogoutButton } from './auth/LogoutButton';

type TestStop = {
    sequence: number;
    address: string;
    minutes: number;
};

export function DeliveryTestRoute({
    userId,
    stops,
}: {
    userId: string;
    stops: TestStop[];
}) {
    return (
        <main className="mx-auto max-w-xl px-4 py-6">
            <Stack spacing={6}>
                <header className="flex items-center gap-3">
                    <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                        <Truck className="size-5" />
                    </div>
                    <Typography className="grow" level="body1" semiBold>
                        Gredice dostava
                    </Typography>
                    <LogoutButton userId={userId} redirectOnLogout />
                </header>
                <Stack spacing={1}>
                    <Typography level="h2" semiBold>
                        Probna ruta
                    </Typography>
                    <Typography className="text-muted-foreground">
                        Ovaj račun služi samo za pregled probne rute u sustavu
                        Android Auto.
                    </Typography>
                </Stack>
                {stops.length === 0 ? (
                    <Typography>
                        Trenutačno nema dostupne probne rute.
                    </Typography>
                ) : (
                    <ol className="space-y-3">
                        {stops.map((stop, index) => (
                            <li key={stop.sequence}>
                                <Card>
                                    <CardContent noHeader>
                                        <Stack spacing={2}>
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <Typography level="body2">
                                                    Dostava {stop.sequence}
                                                </Typography>
                                                {index === 0 && (
                                                    <Chip
                                                        color="success"
                                                        size="sm"
                                                    >
                                                        Trenutačna stanica
                                                    </Chip>
                                                )}
                                            </div>
                                            <Typography level="h5" semiBold>
                                                {stop.address}
                                            </Typography>
                                            <Typography
                                                level="body2"
                                                className="text-muted-foreground"
                                            >
                                                {stop.minutes} min vožnje
                                            </Typography>
                                        </Stack>
                                    </CardContent>
                                </Card>
                            </li>
                        ))}
                    </ol>
                )}
            </Stack>
        </main>
    );
}
