import sanitizeHtml from 'sanitize-html';

// Render only static email content. The UI's general-purpose StyledHtml also
// allows remote images, links and embeds, which could trigger tracking here.
export function emailPreviewDocument(html: string) {
    const body = sanitizeHtml(html, {
        allowedAttributes: {
            '*': ['style'],
            div: ['data-skip-in-text'],
            td: ['colspan', 'rowspan'],
            th: ['colspan', 'rowspan'],
        },
        allowedStyles: {
            '*': {
                color: [/^#[a-f0-9]{3,8}$/i],
                'background-color': [/^#[a-f0-9]{3,8}$/i],
                'font-size': [/^\d{1,2}px$/],
                'font-weight': [/^(?:normal|bold|[1-9]00)$/],
                'font-style': [/^italic$/],
                'text-align': [/^(?:left|right|center|justify)$/],
                'text-decoration': [/^(?:underline|line-through)$/],
                'white-space': [/^pre-wrap$/],
            },
        },
        nonTextTags: [
            'head',
            'title',
            'script',
            'style',
            'textarea',
            'option',
            'xmp',
        ],
        // React Email inserts hidden preview text and spacing before the body.
        exclusiveFilter: ({ attribs }) =>
            attribs['data-skip-in-text'] === 'true',
    });
    return `<!doctype html>
<html lang="hr"><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<style>
body { margin: 0; padding: 16px; font: 15px/1.6 system-ui, sans-serif; color: #242424; background: white; overflow-wrap: anywhere }
body > :first-child, p:first-child { margin-top: 0 }
table { width: 100%; max-width: 100%; border-collapse: collapse }
pre { white-space: pre-wrap }
blockquote { border-left: 3px solid #ddd; margin-left: 0; padding-left: 1em }
</style></head><body>${body}</body></html>`;
}
