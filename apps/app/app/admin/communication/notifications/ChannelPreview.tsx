import { validateHostedImageUrl } from '@gredice/js/urls';
import { Card } from '@gredice/ui/Card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@gredice/ui/Tabs';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import { type CampaignDraft, channels } from './campaignDraft';

export function ChannelPreview({ draft }: { draft: CampaignDraft }) {
    return (
        <Card className="min-w-0 space-y-3 p-4 lg:sticky lg:top-4 lg:self-start">
            <Typography level="h5">Prikaz obavijesti</Typography>
            <Tabs
                defaultValue={
                    channels.find(({ key }) => draft[key])?.key ?? 'inApp'
                }
            >
                <TabsList
                    aria-label="Prikaz po kanalu"
                    className="flex flex-wrap w-full"
                >
                    {channels.map(({ key, label }) => (
                        <TabsTrigger
                            key={key}
                            value={key}
                            className="px-2 text-xs"
                        >
                            {label}
                        </TabsTrigger>
                    ))}
                </TabsList>
                {channels.map(({ key, label }) => (
                    <TabsContent key={key} value={key} className="mt-4">
                        <div className="mb-2 text-xs text-muted-foreground">
                            {label} · {draft[key] ? 'Uključeno' : 'Isključeno'}
                        </div>
                        <div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-sm [overflow-wrap:anywhere]">
                            {key === 'email' && (
                                <p className="border-b pb-2 text-muted-foreground">
                                    Gredice · {draft.header || 'Predmet emaila'}
                                </p>
                            )}
                            {key === 'digest' && (
                                <p className="border-b pb-2 text-muted-foreground">
                                    Gredice · Sažetak obavijesti
                                </p>
                            )}
                            <div className="flex items-start gap-2">
                                {draft.iconUrl &&
                                    !validateHostedImageUrl(draft.iconUrl) && (
                                        <Image
                                            src={draft.iconUrl}
                                            width={32}
                                            height={32}
                                            alt=""
                                            className="size-8 rounded"
                                            unoptimized
                                        />
                                    )}
                                <div className="min-w-0 space-y-1">
                                    {key === 'push' && (
                                        <p className="text-xs text-muted-foreground">
                                            Gredice
                                        </p>
                                    )}
                                    <p className="font-semibold">
                                        {draft.header || 'Naslov obavijesti'}
                                    </p>
                                    <p className="whitespace-pre-wrap">
                                        {draft.content || 'Tekst obavijesti'}
                                    </p>
                                </div>
                            </div>
                            {draft.imageUrl &&
                                !validateHostedImageUrl(draft.imageUrl) && (
                                    <Image
                                        src={draft.imageUrl}
                                        width={480}
                                        height={270}
                                        alt="Slika obavijesti"
                                        className="w-full max-h-52 object-contain rounded"
                                        unoptimized
                                    />
                                )}
                            {draft.linkUrl && (
                                <p className="text-primary underline">
                                    {draft.linkUrl}
                                </p>
                            )}
                            {(draft.actionLabel || draft.actionUrl) && (
                                <div>
                                    <p className="font-medium text-primary">
                                        {draft.actionLabel}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {draft.actionUrl}
                                    </p>
                                </div>
                            )}
                        </div>
                    </TabsContent>
                ))}
            </Tabs>
        </Card>
    );
}
