export function AdventLegalLinks({
    rulesUrl,
    privacyUrl,
}: {
    rulesUrl: string;
    privacyUrl: string;
}) {
    return (
        <nav
            aria-label="Dokumenti adventskog darivanja"
            className="flex flex-wrap gap-x-4 gap-y-2 text-sm"
        >
            <a
                className="underline"
                href={rulesUrl}
                target="_blank"
                rel="noreferrer"
            >
                Pravila darivanja
            </a>
            <a
                className="underline"
                href={privacyUrl}
                target="_blank"
                rel="noreferrer"
            >
                Obavijest o privatnosti
            </a>
        </nav>
    );
}
