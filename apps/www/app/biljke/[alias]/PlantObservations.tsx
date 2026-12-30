import Image from 'next/image';
import { publishedObservations } from '../../../lib/plants/plantEvidence';

const date = new Intl.DateTimeFormat('hr-HR', { timeZone: 'UTC' });

export function PlantObservations({ plantId }: { plantId: number }) {
    const entries = publishedObservations(plantId);
    if (!entries.length) return null;
    return (
        <section aria-labelledby="iskustvo" className="space-y-4">
            <h2 className="text-2xl font-semibold" id="iskustvo">
                Naše iskustvo u Gredicama
            </h2>
            {entries.map((entry) => (
                <article
                    key={`${entry.observedOn}-${entry.author}-${entry.text}`}
                    className="space-y-2"
                >
                    <p className="text-sm">
                        {entry.location} ·{' '}
                        <time dateTime={entry.observedOn}>
                            {date.format(new Date(entry.observedOn))}
                        </time>{' '}
                        · {entry.author}
                    </p>
                    <p>{entry.text}</p>
                    {entry.photo && (
                        <figure>
                            <Image
                                src={entry.photo.image}
                                alt={entry.photo.alt}
                                sizes="(max-width: 640px) 100vw, 640px"
                                className="h-auto w-full max-w-screen-sm rounded-lg"
                            />
                            <figcaption className="text-xs">
                                {entry.photo.credit}
                            </figcaption>
                        </figure>
                    )}
                    <p className="text-sm text-muted-foreground">
                        Provjera sadržaja · {entry.reviewer}, {entry.role} ·{' '}
                        <time dateTime={entry.reviewedOn}>
                            {date.format(new Date(entry.reviewedOn))}
                        </time>
                    </p>
                </article>
            ))}
        </section>
    );
}
