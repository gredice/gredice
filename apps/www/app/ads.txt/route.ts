// Neither ad declaration file is served. Keep crawler requests out of the CMS.
export function GET() {
    return new Response(null, { status: 404 });
}
