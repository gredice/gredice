import { notSproutedRefundMinimumDays } from '@gredice/js/plants';
import { fieldStatusChangeNotifiesCustomer } from '../../../components/raised-beds/fieldStatusNotification';
import type { AdminApprovalTask } from '../../../src/approvalTasks';

const customerNotice = 'Kupac će dobiti obavijest.';

/** What approving the task does for the customer. Refusing it tells nobody. */
export function approvalNotice(task: AdminApprovalTask) {
    if (!task.accountId) return null;
    if (task.kind !== 'plantStatusRequest') return customerNotice;
    if (task.requestedStatus === 'notSprouted') {
        // The task does not carry the sowing date, history or price.
        return `Ako je od sijanja do zahtjeva prošlo najmanje ${notSproutedRefundMinimumDays} dana i biljka prije nije proklijala, kupac dobiva natrag plaćeni iznos u suncokretima, a farmeru se oduzima 50 % njegove cijene sijanja (jednom po sadnji). ${customerNotice}`;
    }
    return fieldStatusChangeNotifiesCustomer(
        task.currentStatus,
        task.requestedStatus,
    )
        ? customerNotice
        : null;
}
