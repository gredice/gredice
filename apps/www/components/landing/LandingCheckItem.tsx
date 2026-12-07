import type { ReactNode } from 'react';

export function LandingCheckItem({ children }: { children: ReactNode }) {
    return (
        <li className="landing-check-item">
            <span>{children}</span>
        </li>
    );
}
