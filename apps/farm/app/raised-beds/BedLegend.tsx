import {
    bedIndicator,
    bedIndicators,
    type PlantPreview,
} from './plantPresentation';

export function BedLegend({ plants }: { plants?: PlantPreview[] }) {
    return (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {Object.entries(bedIndicators).map(([key, { label, badge }]) => {
                const count = plants?.filter(
                    (p) => bedIndicator(p) === key,
                ).length;
                if (count === 0) return null;
                return (
                    <span key={key} className="inline-flex items-center gap-1">
                        <span
                            className={`size-2.5 rounded-full ${badge}`}
                            aria-hidden
                        />
                        {label}
                        {count ? ` · ${count}` : ''}
                    </span>
                );
            })}
        </div>
    );
}
