import { Checkbox } from '@gredice/ui/Checkbox';
import { Input } from '@gredice/ui/Input';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { type CampaignDraft, channels } from './campaignDraft';

const advancedFields: {
    key: keyof Pick<
        CampaignDraft,
        | 'imageUrl'
        | 'iconUrl'
        | 'actionUrl'
        | 'actionLabel'
        | 'eventType'
        | 'category'
    >;
    label: string;
    maxLength: number;
}[] = [
    { key: 'imageUrl', label: 'Adresa slike', maxLength: 2048 },
    { key: 'iconUrl', label: 'Adresa ikone', maxLength: 2048 },
    { key: 'actionLabel', label: 'Naziv gumba', maxLength: 80 },
    { key: 'actionUrl', label: 'Poveznica gumba', maxLength: 2048 },
    { key: 'category', label: 'Kategorija', maxLength: 80 },
    { key: 'eventType', label: 'Vrsta događaja', maxLength: 120 },
];

export function CampaignFields({
    draft,
    onChange,
    schedule,
    onSchedule,
    disabled,
}: {
    draft: CampaignDraft;
    onChange: (update: Partial<CampaignDraft>) => void;
    schedule: string;
    onSchedule: (value: string) => void;
    disabled: boolean;
}) {
    return (
        <Stack spacing={4}>
            <Stack spacing={3}>
                <Typography level="h5">Sadržaj</Typography>
                <Input
                    label="Naziv kampanje"
                    value={draft.name}
                    onChange={(event) => onChange({ name: event.target.value })}
                    required
                    maxLength={160}
                    fullWidth
                    helperText="Vidljiv samo administratorima"
                />
                <Input
                    label="Naslov"
                    value={draft.header}
                    onChange={(event) =>
                        onChange({ header: event.target.value })
                    }
                    required
                    maxLength={160}
                    fullWidth
                />
                <label className="space-y-1 text-sm font-medium">
                    <span>Poruka</span>
                    <textarea
                        className="block rounded-md border border-input bg-field px-3 py-2 w-full font-normal"
                        rows={4}
                        maxLength={2000}
                        required
                        value={draft.content}
                        onChange={(event) =>
                            onChange({ content: event.target.value })
                        }
                    />
                </label>
                <Input
                    label="Poveznica"
                    value={draft.linkUrl}
                    onChange={(event) =>
                        onChange({ linkUrl: event.target.value })
                    }
                    maxLength={2048}
                    fullWidth
                    placeholder="https://gredice.com/…"
                />
                <details>
                    <summary className="cursor-pointer text-sm font-medium">
                        Napredno
                    </summary>
                    <div className="grid gap-3 sm:grid-cols-2 mt-3">
                        {advancedFields.map(({ key, label, maxLength }) => (
                            <Input
                                key={key}
                                label={label}
                                value={draft[key]}
                                onChange={(event) =>
                                    onChange({ [key]: event.target.value })
                                }
                                maxLength={maxLength}
                                fullWidth
                            />
                        ))}
                    </div>
                </details>
            </Stack>
            <Stack spacing={3} className="border-t pt-4">
                <Typography level="h5">Kanali</Typography>
                <div className="flex flex-wrap gap-4">
                    {channels.map(({ key, label }) => (
                        <Checkbox
                            key={key}
                            disabled={disabled}
                            label={label}
                            checked={draft[key]}
                            onCheckedChange={(value) =>
                                onChange({ [key]: value === true })
                            }
                        />
                    ))}
                </div>
                <p className="text-sm text-muted-foreground">
                    Obavijest je namijenjena svim korisnicima. Slanje ovisi o
                    njihovim postavkama.
                </p>
                <Input
                    label="Vrijeme slanja"
                    type="datetime-local"
                    value={schedule}
                    onChange={(event) => onSchedule(event.target.value)}
                    fullWidth
                    helperText="Lokalno vrijeme ovog uređaja. Ostavite prazno za slanje odmah nakon potvrde."
                />
            </Stack>
        </Stack>
    );
}
