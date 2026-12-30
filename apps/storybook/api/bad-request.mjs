// Storybook ships static files without a Next.js route handler.
export default function badRequest(_request, response) {
    response.writeHead(400, {
        'Cache-Control': 'no-store',
        'Content-Type': 'text/plain; charset=utf-8',
    });
    response.end('Bad Request');
}
