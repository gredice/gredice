import { type SVGProps, useId } from 'react';

const outline = '#2f6b12';
const arc = 'M16.4 43 A18 18 0 1 1 49.6 28';

/**
 * A glossy green curved arrow for the garden rotate buttons. The left
 * arrow is the right one mirrored. Decorative: name the button around it.
 */
export function RotateArrowIcon({
    direction,
    ...props
}: SVGProps<SVGSVGElement> & { direction: 'left' | 'right' }) {
    // One gradient per instance, so two arrows on a page never share an id.
    const gradientId = useId();
    const fill = `url(#${gradientId})`;
    return (
        <svg
            aria-hidden="true"
            fill="none"
            viewBox="0 0 64 64"
            xmlns="http://www.w3.org/2000/svg"
            {...props}
        >
            <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#b6ef6e" />
                    <stop offset="1" stopColor="#4fa823" />
                </linearGradient>
            </defs>
            <g
                transform={
                    direction === 'left'
                        ? 'translate(64 0) scale(-1 1)'
                        : undefined
                }
            >
                <path
                    d={arc}
                    stroke={outline}
                    strokeLinecap="round"
                    strokeWidth={13}
                />
                <path
                    d="M40 25 L60 23.5 L51 41.5 Z"
                    fill={fill}
                    stroke={outline}
                    strokeLinejoin="round"
                    strokeWidth={3.5}
                />
                <path
                    d={arc}
                    stroke={fill}
                    strokeLinecap="round"
                    strokeWidth={7.5}
                />
                <path
                    d="M21 23 A13 13 0 0 1 33 17"
                    stroke="#ffffff"
                    strokeLinecap="round"
                    strokeOpacity={0.7}
                    strokeWidth={2.4}
                />
            </g>
        </svg>
    );
}
