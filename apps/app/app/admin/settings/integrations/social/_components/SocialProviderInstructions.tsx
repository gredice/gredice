import { Button } from '@gredice/ui/Button';
import { Card } from '@gredice/ui/Card';
import { Book, Down, ExternalLink } from '@gredice/ui/icons';
import type { SocialProviderSetupGuide } from '../../../../../../src/social/providers/setupGuide';

export function SocialProviderInstructions({
    guide,
}: {
    guide: SocialProviderSetupGuide;
}) {
    const topics = [
        {
            label: 'Koraci za povezivanje',
            content: (
                <>
                    <p className="mb-3 @4xl/setup:hidden">
                        {guide.setupSummary}
                    </p>
                    <ol className="list-decimal space-y-2 pl-4 marker:font-medium marker:text-foreground">
                        {guide.setupSteps.map((step) => (
                            <li key={step}>{step}</li>
                        ))}
                    </ol>
                </>
            ),
        },
        {
            label: 'Pristup i vjerodajnice',
            content: (
                <>
                    <ul className="list-disc space-y-1 pl-4">
                        {guide.requiredAccess.map((item) => (
                            <li key={item}>{item}</li>
                        ))}
                    </ul>
                    <p className="mt-3">
                        {guide.formFields.credentialReference}
                    </p>
                    <dl className="mt-3 space-y-2">
                        {guide.credentialDetails.map((item) => (
                            <div key={item.label}>
                                <dt className="font-medium text-foreground">
                                    {item.label}
                                </dt>
                                <dd>{item.description}</dd>
                            </div>
                        ))}
                    </dl>
                </>
            ),
        },
        {
            label: 'Odredište i mediji',
            content: (
                <>
                    <p>{guide.destinationFormat}</p>
                    <ul className="mt-2 list-disc space-y-1 pl-4">
                        {guide.mediaNotes.map((item) => (
                            <li key={item}>{item}</li>
                        ))}
                    </ul>
                </>
            ),
        },
    ];

    return (
        <Card className="divide-y overflow-clip p-0 text-sm wrap-anywhere">
            <div className="hidden space-y-2 p-4 @4xl/setup:block">
                <h3 className="flex items-center gap-2 font-semibold">
                    <Book
                        aria-hidden
                        className="size-4 text-muted-foreground"
                    />
                    Upute za povezivanje
                </h3>
                <p className="text-muted-foreground">{guide.setupSummary}</p>
            </div>
            {topics.map(({ label, content }) => (
                <details key={label} className="group">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 font-medium hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
                        {label}
                        <Down
                            aria-hidden
                            className="size-4 shrink-0 text-muted-foreground group-open:rotate-180"
                        />
                    </summary>
                    <div className="px-4 pb-4 text-muted-foreground">
                        {content}
                    </div>
                </details>
            ))}
            <div className="px-4 py-1">
                <Button
                    href={guide.docsUrl}
                    navigation="document"
                    target="_blank"
                    rel="noreferrer"
                    variant="link"
                    className="py-2 text-sm"
                    endDecorator={
                        <ExternalLink aria-hidden className="size-3.5" />
                    }
                >
                    Dokumentacija platforme
                </Button>
            </div>
        </Card>
    );
}
