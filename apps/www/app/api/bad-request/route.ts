// Vercel needs a fixed route before Next dispatches the original pathname.
export {
    badRequest as DELETE,
    badRequest as GET,
    badRequest as OPTIONS,
    badRequest as PATCH,
    badRequest as POST,
    badRequest as PUT,
} from '@gredice/js/http';
