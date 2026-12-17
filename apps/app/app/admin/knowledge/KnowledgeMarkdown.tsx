import Image from 'next/image';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { InlineDatabase } from './InlineDatabase';
import styles from './KnowledgeRichEditor.module.css';
import { remarkColumns } from './knowledgeColumns';
import {
    databaseLabel,
    databasePin,
    linkedDatabase,
} from './knowledgeDatabaseLink';
import { checkedBody, imageSource } from './knowledgeModel';

export function KnowledgeMarkdown({
    body,
    onCheck,
}: {
    body: string;
    onCheck?: (body: string) => void;
}) {
    return (
        <div
            className={`${styles.preview} prose max-w-none overflow-x-auto break-words [overflow-wrap:anywhere] dark:prose-invert prose-blockquote:border-primary`}
        >
            <Markdown
                skipHtml
                remarkPlugins={[remarkGfm, remarkColumns]}
                components={{
                    p({ node, children }) {
                        const link = node?.children[0];
                        if (
                            node?.children.length === 1 &&
                            link?.type === 'element' &&
                            link.tagName === 'a' &&
                            !link.properties.title &&
                            typeof link.properties.href === 'string' &&
                            link.children.length === 1 &&
                            link.children[0].type === 'text' &&
                            link.children[0].value === databaseLabel
                        ) {
                            const id = linkedDatabase(link.properties.href);
                            if (id)
                                return (
                                    <div className="not-prose my-4 min-w-0">
                                        <InlineDatabase
                                            id={id}
                                            pin={databasePin(
                                                link.properties.href,
                                            )}
                                        />
                                    </div>
                                );
                        }
                        return <p>{children}</p>;
                    },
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
                        if (href && /^#member-[a-f0-9]{64}$/.test(href))
                            return (
                                <span
                                    data-member-mention={href.slice(1)}
                                    className="rounded bg-primary/10 px-1 font-medium"
                                >
                                    {children}
                                </span>
                            );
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
