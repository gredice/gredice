export function SocialTargetChoice({
    label,
    choices,
    value,
    onChange,
}: {
    label: string;
    choices: [string, string][];
    value: string;
    onChange: (value: string) => void;
}) {
    return (
        <fieldset className="flex min-w-0 flex-wrap gap-2">
            <legend className="sr-only">{label}</legend>
            {choices.map(([id, text]) => (
                <label
                    key={id}
                    className="flex min-h-10 flex-1 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted/50 has-checked:border-primary has-checked:bg-muted/70 has-focus-visible:ring-2 has-focus-visible:ring-ring"
                >
                    <input
                        type="radio"
                        name="targetChoice"
                        value={id}
                        checked={value === id}
                        onChange={() => onChange(id)}
                        className="size-4 shrink-0 accent-primary"
                    />
                    {text}
                </label>
            ))}
        </fieldset>
    );
}
