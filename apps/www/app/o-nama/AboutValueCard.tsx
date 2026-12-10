import { Typography } from '@gredice/ui/Typography';
import type { ReactNode } from 'react';

export function AboutValueCard({
    icon,
    title,
    description,
    microCopy,
}: {
    icon: ReactNode;
    title: string;
    description: string;
    microCopy: string;
}) {
    return (
        <li className="flex flex-col gap-3 rounded-2xl border border-tertiary border-b-4 bg-card p-6 sm:p-7">
            {icon}
            <Typography level="h5" component="h3" className="mt-1">
                {title}
            </Typography>
            <Typography level="body1" secondary className="text-pretty">
                {description}
            </Typography>
            <Typography
                level="body2"
                semiBold
                className="mt-auto pt-2 text-brand"
            >
                {microCopy}
            </Typography>
        </li>
    );
}
