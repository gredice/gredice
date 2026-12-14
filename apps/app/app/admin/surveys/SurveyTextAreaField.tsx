export function SurveyTextAreaField({
    value,
    onChange,
    label,
    name,
}: {
    value: string;
    onChange: (value: string) => void;
    label: string;
    name: string;
}) {
    return (
        <label className="space-y-1">
            <span className="block text-sm font-medium text-foreground">
                {label}
            </span>
            <textarea
                className="min-h-24 w-full rounded-md border bg-field px-3 py-2 text-sm outline-hidden focus:border-ring focus:ring-2 focus:ring-ring/30"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                name={name}
            />
        </label>
    );
}
