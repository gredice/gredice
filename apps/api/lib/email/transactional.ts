import { sendEmail } from '@gredice/email/acs';
import { customerDeliveryNotificationCopy } from '@gredice/notifications/customer-delivery';
import EmailVerifyEmailTemplate, {
    type EmailVerifyEmailTemplateProps,
} from '@gredice/transactional/emails/Account/email-verify';
import AccountInvitationEmailTemplate, {
    type AccountInvitationEmailTemplateProps,
} from '@gredice/transactional/emails/Account/invitation';
import ResetPasswordEmailTemplate, {
    type ResetPasswordEmailTemplateProps,
} from '@gredice/transactional/emails/Account/reset-password';
import WelcomeEmailTemplate, {
    type WelcomeEmailTemplateProps,
} from '@gredice/transactional/emails/Account/welcome';
import BillingDocumentsEmailTemplate, {
    type BillingDocumentsEmailTemplateProps,
} from '@gredice/transactional/emails/Commerce/billing-documents';
import OrderConfirmationEmailTemplate, {
    type OrderConfirmationEmailTemplateProps,
} from '@gredice/transactional/emails/Commerce/order-confirmation';
import BirthdayEmailTemplate, {
    type BirthdayEmailTemplateProps,
} from '@gredice/transactional/emails/Notifications/birthday';
import DeliveryCancelledEmailTemplate, {
    type DeliveryCancelledEmailTemplateProps,
} from '@gredice/transactional/emails/Notifications/delivery-cancelled';
import DeliveryLifecycleUpdateEmailTemplate, {
    type DeliveryLifecycleUpdateEmailTemplateProps,
} from '@gredice/transactional/emails/Notifications/delivery-lifecycle-update';
import DeliveryReadyEmailTemplate, {
    type DeliveryReadyEmailTemplateProps,
} from '@gredice/transactional/emails/Notifications/delivery-ready';
import DeliveryScheduledEmailTemplate, {
    type DeliveryScheduledEmailTemplateProps,
} from '@gredice/transactional/emails/Notifications/delivery-scheduled';
import DeliverySurveyEmailTemplate, {
    type DeliverySurveyEmailTemplateProps,
} from '@gredice/transactional/emails/Notifications/delivery-survey';
import EmailNotificationsBulkTemplate, {
    type EmailNotificationsBulkTemplateProps,
} from '@gredice/transactional/emails/Notifications/notifications-bulk';

export async function sendEmailVerify(
    to: string,
    config: EmailVerifyEmailTemplateProps,
    userId: string,
) {
    return await sendEmail({
        from: 'suncokret@obavijesti.gredice.com',
        to,
        subject: 'Gredice - potvrda email adrese',
        template: EmailVerifyEmailTemplate(config),
        templateName: 'account-email-verify',
        messageType: 'account',
        metadata: { userId },
    });
}

export async function sendResetPassword(
    to: string,
    config: ResetPasswordEmailTemplateProps,
    userId: string,
) {
    return await sendEmail({
        from: 'suncokret@obavijesti.gredice.com',
        to,
        subject: 'Gredice - promjena zaporke',
        template: ResetPasswordEmailTemplate(config),
        templateName: 'account-reset-password',
        messageType: 'account',
        metadata: { userId },
    });
}

export async function sendWelcome(
    to: string,
    config: WelcomeEmailTemplateProps,
    userId: string,
) {
    return await sendEmail({
        from: 'suncokret@obavijesti.gredice.com',
        to,
        subject: 'Dobrodošli u Gredice',
        template: WelcomeEmailTemplate(config),
        templateName: 'account-welcome',
        messageType: 'account',
        metadata: { userId },
    });
}

export async function sendOrderConfirmation(
    to: string,
    config: OrderConfirmationEmailTemplateProps,
    options: {
        abortSignal?: AbortSignal;
        beforeProviderSubmission?: () => Promise<void>;
        existingEmailLogId?: number;
        providerOperationId?: string;
    } = {},
) {
    return await sendEmail({
        from: 'suncokret@obavijesti.gredice.com',
        to,
        subject: 'Gredice - potvrda narudžbe',
        template: OrderConfirmationEmailTemplate(config),
        templateName: 'commerce-order-confirmation',
        messageType: 'commerce',
        metadata: {
            orderReference: config.orderReference ?? null,
        },
        abortSignal: options.abortSignal,
        beforeProviderSubmission: options.beforeProviderSubmission,
        existingEmailLogId: options.existingEmailLogId,
        operationId: options.providerOperationId,
    });
}

export async function sendBillingDocuments(
    to: string,
    config: BillingDocumentsEmailTemplateProps,
    metadata: Record<string, unknown>,
) {
    return await sendEmail({
        from: 'suncokret@obavijesti.gredice.com',
        to,
        subject: 'Gredice - dokumenti narudžbe',
        template: BillingDocumentsEmailTemplate(config),
        templateName: 'commerce-billing-documents',
        messageType: 'commerce',
        metadata,
    });
}

export async function sendDeliveryScheduled(
    to: string,
    config: DeliveryScheduledEmailTemplateProps,
    options: {
        abortSignal?: AbortSignal;
        beforeProviderSubmission?: () => Promise<void>;
        existingEmailLogId?: number;
        providerOperationId?: string;
    } = {},
) {
    const templateProps = {
        ...config,
        email: config.email ?? to,
    } satisfies DeliveryScheduledEmailTemplateProps;

    return await sendEmail({
        from: 'suncokret@obavijesti.gredice.com',
        to,
        subject: 'Gredice - termin tvoje dostave',
        template: DeliveryScheduledEmailTemplate(templateProps),
        templateName: options.existingEmailLogId
            ? 'checkout-notification'
            : 'delivery-scheduled',
        messageType: options.existingEmailLogId ? 'checkout' : 'delivery',
        abortSignal: options.abortSignal,
        beforeProviderSubmission: options.beforeProviderSubmission,
        existingEmailLogId: options.existingEmailLogId,
        operationId: options.providerOperationId,
    });
}

export async function sendDeliveryReady(
    to: string,
    config: DeliveryReadyEmailTemplateProps,
) {
    const templateProps = {
        ...config,
        email: config.email ?? to,
    } satisfies DeliveryReadyEmailTemplateProps;

    return await sendEmail({
        from: 'suncokret@obavijesti.gredice.com',
        to,
        subject: 'Gredice - dostava je spremna',
        template: DeliveryReadyEmailTemplate(templateProps),
    });
}

export async function sendDeliveryCancelled(
    to: string,
    config: DeliveryCancelledEmailTemplateProps,
) {
    const templateProps = {
        ...config,
        email: config.email ?? to,
    } satisfies DeliveryCancelledEmailTemplateProps;
    return await sendEmail({
        from: 'suncokret@obavijesti.gredice.com',
        to,
        subject: 'Gredice - dostava je otkazana',
        template: DeliveryCancelledEmailTemplate(templateProps),
    });
}

export async function sendDeliveryLifecycleUpdate(
    to: string,
    config: DeliveryLifecycleUpdateEmailTemplateProps,
    options: { providerOperationId?: string } = {},
) {
    const templateProps = {
        ...config,
        email: config.email ?? to,
    } satisfies DeliveryLifecycleUpdateEmailTemplateProps;
    const content = customerDeliveryNotificationCopy(config.event);

    return await sendEmail({
        from: 'suncokret@obavijesti.gredice.com',
        to,
        subject: `Gredice - ${content.title}`,
        template: DeliveryLifecycleUpdateEmailTemplate(templateProps),
        templateName: 'delivery-lifecycle-update',
        messageType: 'delivery',
        operationId: options.providerOperationId,
        metadata: {
            deliveryRequestId: config.event.requestId,
            lifecycleMilestone: config.event.milestone,
        },
    });
}

export async function sendNotificationsBulk(
    to: string,
    config: EmailNotificationsBulkTemplateProps,
) {
    return await sendEmail({
        from: 'suncokret@obavijesti.gredice.com',
        to,
        subject: 'Gredice - nove obavijesti',
        template: EmailNotificationsBulkTemplate(config),
        templateName: 'notifications-bulk',
        messageType: 'notifications',
    });
}

export async function sendDeliverySurvey(
    to: string,
    config: DeliverySurveyEmailTemplateProps,
) {
    return await sendEmail({
        from: 'suncokret@obavijesti.gredice.com',
        to,
        subject: 'Gredice - podijeli dojam o dostavama',
        template: DeliverySurveyEmailTemplate(config),
        templateName: 'delivery-survey',
        messageType: 'survey',
    });
}

export async function sendBirthdayGreeting(
    to: string,
    config: Omit<BirthdayEmailTemplateProps, 'email'>,
) {
    const subject = config.late
        ? 'Gredice - rođendanski poklon stiže!'
        : 'Gredice - sretan rođendan!';
    return await sendEmail({
        from: 'suncokret@obavijesti.gredice.com',
        to,
        subject,
        template: BirthdayEmailTemplate({
            ...config,
            email: to,
        }),
    });
}

export async function sendAccountInvitation(
    accountId: string,
    to: string,
    config: AccountInvitationEmailTemplateProps,
) {
    return await sendEmail({
        from: 'suncokret@obavijesti.gredice.com',
        to,
        subject: 'Gredice - pozivnica za pridruživanje',
        template: AccountInvitationEmailTemplate(config),
        templateName: 'account-invitation',
        metadata: { accountId },
        messageType: 'account',
    });
}
