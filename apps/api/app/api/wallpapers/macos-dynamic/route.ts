import wallpaperRoutes from '../../_handlers/wallpaperRoutes';

export const maxDuration = 300;

export const POST = wallpaperRoutes.postMacosDynamic.handler;
export const DELETE = wallpaperRoutes.deleteMacosDynamic.handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
