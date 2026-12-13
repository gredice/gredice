import type { SocialProvider } from '@gredice/storage';
import { CompanyFacebook, CompanyReddit, CompanyX } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';

const badges = {
    facebook: (
        <CompanyFacebook className="size-full rounded-full bg-white text-[#0866ff]" />
    ),
    instagram: (
        <svg
            viewBox="0 0 24 24"
            className="size-full rounded-[26%] bg-linear-to-tr from-amber-400 via-pink-600 to-violet-600"
            fill="none"
            stroke="white"
            strokeWidth="1.8"
        >
            <title>Instagram</title>
            <rect x="4" y="4" width="16" height="16" rx="4.5" />
            <circle cx="12" cy="12" r="3.8" />
            <circle cx="17" cy="7.5" r="1.1" stroke="none" fill="white" />
        </svg>
    ),
    reddit: (
        <CompanyReddit className="size-full rounded-full bg-white text-[#ff4500]" />
    ),
    whatsapp: (
        <svg
            viewBox="0 0 24 24"
            className="size-full rounded-full bg-[#1cb65b]"
            fill="none"
            stroke="white"
        >
            <title>WhatsApp</title>
            <path strokeWidth="1.5" d="M5 16a8.2 8.2 0 1 1 3 3l-4 1Z" />
            <path
                fill="white"
                d="M9 8h1l1 2-1 1a6 6 0 0 0 3 3l1-1 2 1v1q-1 2-4 0a10 10 0 0 1-4-5q0-2 1-2Z"
            />
        </svg>
    ),
    x: (
        <CompanyX className="size-full rounded-[22%] bg-black p-[18%] text-white" />
    ),
    tiktok: (
        <svg
            viewBox="0 0 24 24"
            className="size-full rounded-[24%] bg-black"
            fill="none"
            strokeWidth="3.2"
        >
            <title>TikTok</title>
            {['#25f4ee', '#fe2c55', 'white'].map((stroke, index) => (
                <path
                    key={stroke}
                    d="M10 12a3.7 3.7 0 1 0 3 3.6V4c0 3 2.4 5.4 5.6 5.4"
                    stroke={stroke}
                    transform={
                        ['translate(-1 -.6)', 'translate(1 .6)', ''][index]
                    }
                />
            ))}
        </svg>
    ),
    linkedin: (
        <span className="grid size-full place-items-center rounded-[16%] bg-[#0a66c2] font-bold text-white">
            in
        </span>
    ),
    threads: (
        <span className="grid size-full place-items-center rounded-[22%] bg-black text-white">
            @
        </span>
    ),
    google_business: (
        <span className="grid size-full place-items-center rounded-full bg-white font-bold text-[#1a73e8]">
            G
        </span>
    ),
} satisfies Record<SocialProvider, ReactNode>;

export function PublishingProviderIcon({
    provider,
    className,
}: {
    provider: SocialProvider;
    className?: string;
}) {
    return (
        <span
            aria-hidden
            className={cx(
                'inline-flex size-5 shrink-0 rounded-[24%] text-xs leading-none',
                className,
            )}
        >
            {badges[provider]}
        </span>
    );
}
