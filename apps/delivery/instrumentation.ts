import { logNodeRuntimeVersion } from '@gredice/js/observability';

export function register() {
    logNodeRuntimeVersion('Delivery');
}
