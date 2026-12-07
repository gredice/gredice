import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../utils';
import { AvatarImage } from './AvatarImage';

export type AvatarProps = HTMLAttributes<HTMLDivElement> & {
    size?: 'sm' | 'md' | 'lg';
    /** Image `sizes` when a class renders the avatar larger than `size`. */
    imageSizes?: string;
} & (
        | {
              children: ReactNode;
              src?: never;
              alt?: never;
          }
        | {
              children?: never;
              src: string;
              alt: string;
          }
    );

const sizeClassNames = {
    sm: 'size-6 text-xs',
    md: 'size-9',
    lg: 'size-12 text-lg',
};

export function Avatar({
    alt,
    children,
    className,
    imageSizes,
    size = 'md',
    src,
    ...rest
}: AvatarProps) {
    return (
        <div
            className={cx(
                'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted text-muted-foreground',
                sizeClassNames[size],
                className,
            )}
            {...rest}
        >
            {src ? (
                <AvatarImage
                    alt={alt}
                    size={size}
                    sizes={imageSizes}
                    source={src}
                />
            ) : (
                children
            )}
        </div>
    );
}
