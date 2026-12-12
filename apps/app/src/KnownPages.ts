import { slugify } from '@gredice/js/slug';
import type { SocialProvider } from '@gredice/storage';
import type { Route } from 'next';

export const KnownPages = {
    Dashboard: '/admin',
    Settings: '/admin/settings',
    Directories: '/admin/directories',
    DirectoriesActivity: '/admin/directories/activity',
    CommunityEdits: '/admin/community-edits',
    CommunityEdit: (requestId: number) =>
        `/admin/community-edits/${requestId}` as Route,
    Knowledge: '/admin/knowledge',
    KnowledgePage: (id: string) => `/admin/knowledge/${id}` as Route,
    Projects: '/admin/projects',
    SocialPlanner: '/admin/social-planner',
    CmsPages: '/admin/cms/pages',
    CmsPageCreate: '/admin/cms/pages/create',
    CmsPageCreateTemplate: (template: 'blog' | 'changelog') =>
        `/admin/cms/pages/create?template=${template}` as Route,
    CmsPageEdit: (pageId: number) => `/admin/cms/pages/${pageId}/edit` as Route,
    CmsPagePreview: (pageId: number) =>
        `/admin/cms/pages/${pageId}/preview` as Route,
    CmsPageWwwPreview: (pageId: number) =>
        `/admin/cms/pages/${pageId}/preview/www` as Route,
    DirectoryEntityTypePath: '/admin/directories/[entityType]',
    DirectoryEntityType: (entityTypeName: string) =>
        `/admin/directories/${entityTypeName}` as Route,
    DirectoryEntityTypeEdit: (entityTypeName: string) =>
        `/admin/directories/${entityTypeName}/edit` as Route,
    DirectoryEntityTypeCreate: '/admin/directories/entity-types/create',
    DirectoryEntityTypeAttributeDefinitions: (entityTypeName: string) =>
        `/admin/directories/${entityTypeName}/attribute-definitions` as Route,
    DirectoryEntityTypeAttributeDefinitionCategory: (
        entityTypeName: string,
        id: number,
    ) =>
        `/admin/directories/${entityTypeName}/attribute-definitions/categories/${id}` as Route,
    DirectoryEntityTypeAttributeDefinition: (
        entityTypeName: string,
        id: number,
    ) =>
        `/admin/directories/${entityTypeName}/attribute-definitions/${id}` as Route,
    DirectoryEntity: (entityTypeName: string, entityId: number) =>
        `/admin/directories/${entityTypeName}/${entityId}` as Route,
    DirectoryEntityPreview: (entityTypeName: string, entityId: number) =>
        `/admin/directories/${entityTypeName}/${entityId}/preview` as Route,
    DirectoryEntityPath: '/admin/directories/[entityType]/[entityId]',
    DirectoryCategoryCreate: '/admin/directories/categories/create',
    DirectoryCategoryEdit: (categoryId: number) =>
        `/admin/directories/categories/${categoryId}/edit` as Route,
    Users: '/admin/users',
    User: (userId: string) => `/admin/users/${userId}` as Route,
    Schedule: '/admin/schedule',
    Approvals: '/admin/approvals',
    Automations: '/admin/automations',
    AutomationCreate: '/admin/automations/create',
    Automation: (automationId: number) =>
        `/admin/automations/${automationId}` as Route,
    SowingStatistics: '/admin/statistics/sowing',
    DeliveryRequestStatistics: '/admin/statistics/delivery-requests',
    UsersStatistics: '/admin/statistics/users',
    OperationsStatistics: '/admin/statistics/operations',
    RecordsStatistics: '/admin/statistics/records',
    SunflowersStatistics: '/admin/statistics/sunflowers',
    Accounts: '/admin/accounts',
    Account: (accountId: string) => `/admin/accounts/${accountId}` as Route,
    Farms: '/admin/farms',
    Farm: (farmId: number) => `/admin/farms/${farmId}` as Route,
    Weather: '/admin/weather',
    Achievements: '/admin/achievements',
    Gardens: '/admin/gardens',
    Garden: (gardenId: number) => `/admin/gardens/${gardenId}` as Route,
    CommunicationInbox: '/admin/communication/inbox',
    CommunicationEmails: '/admin/communication/emails',
    CommunicationEmail: (emailId: number) =>
        `/admin/communication/emails/${emailId}` as Route,
    CommunicationSlack: '/admin/communication/slack',
    Feedback: '/admin/feedback',
    Notifications: '/admin/communication/notifications',
    Surveys: '/admin/surveys',
    SurveyCreate: '/admin/surveys/create',
    Survey: (surveyId: string) => `/admin/surveys/${surveyId}` as Route,
    SurveyDesign: (surveyId: string) =>
        `/admin/surveys/${surveyId}/design` as Route,
    SurveyDesignCopy: (surveyId: string, sourceVersionId: string) =>
        `/admin/surveys/${surveyId}/design?sourceVersionId=${encodeURIComponent(sourceVersionId)}` as Route,
    SurveyDesignEdit: (surveyId: string, versionId: string) =>
        `/admin/surveys/${surveyId}/design?editVersionId=${encodeURIComponent(versionId)}` as Route,
    SurveyDesignPreview: (surveyId: string, versionId: string) =>
        `/admin/surveys/${surveyId}/design?previewVersionId=${encodeURIComponent(versionId)}` as Route,
    SurveySends: (surveyId: string) =>
        `/admin/surveys/${surveyId}/sends` as Route,
    SurveyResponses: (surveyId: string) =>
        `/admin/surveys/${surveyId}/responses` as Route,
    SurveyResponsesExport: (surveyId: string) =>
        `/admin/surveys/${surveyId}/responses/export` as Route,
    SurveyStatistics: (surveyId: string) =>
        `/admin/surveys/${surveyId}/statistics` as Route,
    SurveyResponse: (surveyId: string, responseId: string) =>
        `/admin/surveys/${surveyId}/responses/${responseId}` as Route,
    SurveyResponsesForMonth: (surveyId: string, monthKey: string) =>
        `/admin/surveys/${surveyId}/responses?monthKey=${encodeURIComponent(monthKey)}` as Route,
    Logout: '/logout',
    RaisedBeds: '/admin/raised-beds',
    RaisedBed: (raisedBedId: number) =>
        `/admin/raised-beds/${raisedBedId}` as Route,
    Greenhouse: '/admin/greenhouse',
    HarvestTraces: '/admin/harvest-traces',
    HarvestTrace: (traceId: number) =>
        `/admin/harvest-traces/${traceId}` as Route,
    Transactions: '/admin/transactions',
    Transaction: (transactionId: number) =>
        `/admin/transactions/${transactionId}` as Route,
    Sunflowers: '/admin/sunflowers',
    BillingReconciliation: '/admin/billing/reconciliation',
    BillingPreviews: '/admin/billing/previews',
    BillingPreviewInvoice: (invoiceId: number) =>
        `/admin/billing/previews?source=invoice&invoiceId=${invoiceId}` as Route,
    BillingPreviewReceipt: (receiptId: number) =>
        `/admin/billing/previews?source=receipt&receiptId=${receiptId}` as Route,
    Invoices: '/admin/invoices',
    CreateInvoice: '/admin/invoices/create',
    Invoice: (invoiceId: number) => `/admin/invoices/${invoiceId}` as Route,
    Receipts: '/admin/receipts',
    Receipt: (receiptId: number) => `/admin/receipts/${receiptId}` as Route,
    ShoppingCarts: '/admin/shopping-carts',
    ShoppingCart: (cartId: number) =>
        `/admin/shopping-carts/${cartId}` as Route,
    Outlet: '/admin/outlet',
    OutletCreate: '/admin/outlet/create',
    OutletOffer: (offerId: number) => `/admin/outlet/${offerId}` as Route,
    OutletOfferEdit: (offerId: number) =>
        `/admin/outlet/${offerId}/edit` as Route,
    Operations: '/admin/operations',
    Operation: (operationId: number) =>
        `/admin/operations/${operationId}` as Route,
    SowingTask: (raisedBedFieldId: number, plantCycleEventId: number) =>
        `/admin/operations/sowing/${raisedBedFieldId}/${plantCycleEventId}` as Route,
    Sensors: '/admin/sensors',
    Cache: '/admin/cache',
    Occasions: '/admin/occasions',

    // Inventory management
    Inventory: '/admin/inventory',
    InventoryCreate: '/admin/inventory/create',
    InventoryConfig: (inventoryId: number) =>
        `/admin/inventory/${inventoryId}` as Route,
    InventoryPrintout: (inventoryId: number) =>
        `/admin/inventory/${inventoryId}/printout` as Route,
    InventoryConfigEdit: (inventoryId: number) =>
        `/admin/inventory/${inventoryId}/edit` as Route,
    InventoryItemCreate: (inventoryId: number) =>
        `/admin/inventory/${inventoryId}/items/create` as Route,
    InventoryItem: (inventoryId: number, itemId: number) =>
        `/admin/inventory/${inventoryId}/items/${itemId}` as Route,

    // AI
    AiAnalytics: '/admin/ai-analytics',
    SocialPublishing: '/admin/social-publishing',
    SocialIntegrationInstall: (provider: SocialProvider | string) =>
        `/admin/settings/integrations/social/${provider}/install` as Route,
    SocialIntegrationAccount: (
        provider: SocialProvider | string,
        accountId: number,
    ) =>
        `/admin/settings/integrations/social/${provider}/${accountId}` as Route,

    // Farmer payouts
    FarmerPayouts: '/admin/farmers/payouts',
    FarmerPayout: (id: number) => `/admin/farmers/payouts/${id}` as Route,
    FarmerPrices: '/admin/farmers/prices',
    FarmerDocumentation: '/admin/farmers/documentation',
    FarmerDocumentationPrintout: '/admin/farmers/documentation/printout',

    // Delivery management
    DeliverySlots: '/admin/delivery/slots',
    DeliveryRequests: '/admin/delivery/requests',
    DeliveryOperations: '/admin/delivery/operations',
    DeliveryNotifications: '/admin/delivery/notifications',

    // External links
    StripePayment: (paymentId: string) =>
        `https://dashboard.stripe.com/payments/${paymentId}`,
    GrediceOperations: `https://www.gredice.com/radnje`,
    GrediceOperation: (operationAlias: string) =>
        `https://www.gredice.com/radnje/${slugify(operationAlias)}`,
    GrediceUser: (publicId: string) =>
        `https://www.gredice.com/korisnici/${publicId}`,
    GredicePublicGarden: (gardenId: number) =>
        `https://www.gredice.com/vrtovi/${gardenId.toString()}`,
} as const;
