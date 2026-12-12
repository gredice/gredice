import type { Route } from 'next';
import type { ReactNode } from 'react';
import { Navigate } from '../icons';
import { Link } from '../Link';

export function DebugToolList<T extends string>({
    tools,
}: {
    tools: ReadonlyArray<{
        href: Route<T>;
        title: string;
        description: string;
        icon: ReactNode;
    }>;
}) {
    return (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-xs">
            {tools.map(({ href, title, description, icon }) => (
                <li key={href}>
                    <Link
                        href={href}
                        prefetch={false}
                        className="group flex items-center gap-3 px-4 py-4 transition-colors hover:bg-brand/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand sm:px-5"
                    >
                        <span
                            aria-hidden
                            className="grid size-10 shrink-0 place-items-center [&>svg]:size-full"
                        >
                            {icon}
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block font-semibold group-hover:text-brand">
                                {title}
                            </span>
                            <span className="mt-0.5 block text-sm leading-snug text-foreground/70">
                                {description}
                            </span>
                        </span>
                        <Navigate
                            aria-hidden
                            className="size-4 shrink-0 text-foreground/50 group-hover:text-brand"
                        />
                    </Link>
                </li>
            ))}
        </ul>
    );
}
