'use client';

import dynamic from 'next/dynamic';
import { useHasOpened } from '../hooks/useHasOpened';
import { usePaymentStatusParam } from '../useUrlState';

const PaymentSuccessfulPanel = dynamic(
    () =>
        import('./PaymentSuccessfulPanel').then(
            (module) => module.PaymentSuccessfulPanel,
        ),
    { loading: () => null },
);

export function PaymentSuccessfulMessage() {
    const [showSuccessMessage, setShowSuccessMessage] = usePaymentStatusParam();
    // Accept the legacy spelling for checkouts started before this deployment.
    const isSuccess =
        showSuccessMessage === 'uspjesno' || showSuccessMessage === 'uspijesno';
    const hasOpened = useHasOpened(isSuccess);
    return hasOpened ? (
        <PaymentSuccessfulPanel
            isSuccess={isSuccess}
            onClose={() => void setShowSuccessMessage(null)}
        />
    ) : null;
}
