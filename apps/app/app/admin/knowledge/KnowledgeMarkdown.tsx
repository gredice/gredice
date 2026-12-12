import Image from 'next/image';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { checkedBody, imageSource } from './knowledgeModel';

export function KnowledgeMarkdown({
    body,
    onCheck,
}: {
    body: string;
    onCheck?: (body: string) => void;
}) {
    return (
        <div className="prose prose-sm max-w-none overflow-x-auto break-words [overflow-wrap:anywhere] dark:prose-invert prose-blockquote:border-primary">
            <Markdown
                skipHtml
                remarkPlugins={[remarkGfm]}
                components={{
                    li({ node, children, className }) {
                        return (
                            <li
                                className={className}
                                data-offset={node?.position?.start.offset}
                            >
                                {children}
                            </li>
                        );
                    },
                    input({ checked }) {
                        return (
                            <input
                                type="checkbox"
                                checked={Boolean(checked)}
                                aria-label="Stavka popisa"
                                disabled={!onCheck}
                                onChange={(event) => {
                                    const offset = Number(
                                        event.currentTarget.closest('li')
                                            ?.dataset.offset,
                                    );
                                    const updated = checkedBody(
                                        body,
                                        offset,
                                        event.currentTarget.checked,
                                    );
                                    if (updated !== body) onCheck?.(updated);
                                }}
                            />
                        );
                    },
                    img({ src, alt }) {
                        const path = imageSource(src);
                        return path ? (
                            <a href={path} target="_blank" rel="noreferrer">
                                <Image
                                    unoptimized
                                    width={800}
                                    height={380}
                                    loading="lazy"
                                    className="max-h-96 w-auto object-contain"
                                    src={path}
                                    alt={alt ?? ''}
                                />
                            </a>
                        ) : (
                            <span>{alt || 'Vanjska slika'}</span>
                        );
                    },
                    a({ href, children }) {
                        if (
                            !href ||
                            !/^(https?:\/\/|mailto:|\/(?!\/)|#)/i.test(href) ||
                            href.includes('\\')
                        )
                            return <span>{children}</span>;
                        return (
                            <a href={href} rel="noreferrer">
                                {children}
                            </a>
                        );
                    },
                }}
            >
                {body}
            </Markdown>
        </div>
    );
}
