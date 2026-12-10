/** The short instructions of one guide task, in the order they are done. */
export function FirstBedGuideTaskSteps({ steps }: { steps: string[] }) {
    return (
        <ol className="m-0 flex list-decimal flex-col gap-3 rounded-xl bg-muted py-5 pr-5 pl-10 marker:font-semibold marker:text-secondary-foreground sm:py-6 sm:pr-6 sm:pl-11 dark:bg-accent">
            {steps.map((step) => (
                <li key={step} className="pl-1 text-pretty leading-relaxed">
                    {step}
                </li>
            ))}
        </ol>
    );
}
