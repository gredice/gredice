/**
 * Server code that the browser cannot load. When a file in `importers` imports
 * one of the `sources`, it gets `mock` from this folder instead. Both match the
 * end of the path, and the first match counts.
 */
const serverModuleMocks = [
    {
        mock: 'billingPagesMock.ts',
        sources: [
            '@gredice/storage',
            '/lib/auth/auth',
            '/components/admin/navigation',
            '/InvoicesTable',
            '/actions',
        ],
        importers: [
            '/admin/billing/previews/page.tsx',
            '/admin/billing/reconciliation/page.tsx',
            '/admin/invoices/[invoiceId]/edit/page.tsx',
            '/admin/invoices/[invoiceId]/page.tsx',
            '/admin/invoices/create/page.tsx',
            '/admin/receipts/[receiptId]/page.tsx',
            '/admin/transactions/[transactionId]/page.tsx',
            '/InvoiceActions.tsx',
            '/InvoiceForm.tsx',
            '/ReceiptActions.tsx',
        ],
    },
    {
        mock: 'inventoryPagesMock.ts',
        sources: [
            '@gredice/storage',
            '/lib/auth/auth',
            '/components/admin/navigation',
            '/inventoryActions',
        ],
        importers: [
            '/admin/inventory/[inventoryId]/edit/page.tsx',
            '/admin/inventory/[inventoryId]/items/[itemId]/page.tsx',
            '/admin/inventory/[inventoryId]/items/create/page.tsx',
            '/admin/inventory/create/page.tsx',
            '/DeleteInventoryItemEventButton.tsx',
        ],
    },
    {
        mock: 'directoryPagesMock.ts',
        sources: [
            '@gredice/storage',
            '/lib/auth/auth',
            '/components/admin/navigation',
            '/components/admin/RelatedKnowledge',
            '/definitionActions',
            '/entitiesActions',
            '/entityActions',
            '/entityFormActions',
            '/entityTypeCategoryActions',
            '/importEntityData',
            '/PlantRelationshipAuthoringPanel',
            '/saveEntityInventory',
        ],
        importers: [
            '/admin/directories/[entityType]/[entityId]/AttributeCategoryDefinitionItem.tsx',
            '/admin/directories/[entityType]/[entityId]/EntityActions.tsx',
            '/admin/directories/[entityType]/[entityId]/EntityDeleteDialog.tsx',
            '/admin/directories/[entityType]/[entityId]/EntityLinksPanel.tsx',
            '/admin/directories/[entityType]/[entityId]/page.tsx',
            '/admin/directories/[entityType]/attribute-definitions/[id]/Form.tsx',
            '/admin/directories/[entityType]/attribute-definitions/[id]/FormCategorySelect.tsx',
            '/admin/directories/[entityType]/attribute-definitions/[id]/page.tsx',
            '/admin/directories/[entityType]/attribute-definitions/categories/[id]/Form.tsx',
            '/admin/directories/[entityType]/attribute-definitions/categories/[id]/page.tsx',
            '/admin/directories/[entityType]/edit/EntityTypeEditForm.tsx',
            '/admin/directories/[entityType]/edit/page.tsx',
            '/admin/directories/categories/[categoryId]/edit/EditEntityTypeCategoryPage.tsx',
            '/admin/directories/categories/[categoryId]/edit/page.tsx',
            '/admin/directories/categories/create/page.tsx',
            '/admin/directories/entity-types/create/page.tsx',
            '/attributes/AttributeInput.tsx',
            '/buttons/CreateAttributeDefinitionButton.tsx',
            '/buttons/CreateAttributeDefinitionCategoryButton.tsx',
            '/components/admin/directories/AttributeDefinitionsList.tsx',
            '/components/admin/directories/AttributeDefinitionsListClient.tsx',
            '/components/admin/directories/TableAttributeOrderSection.tsx',
            '/typed/ImageInput.tsx',
            '/typed/SelectEntity.tsx',
        ],
    },
    {
        mock: 'stockCardMock.ts',
        sources: ['@gredice/storage', '/lib/auth/auth', 'next/cache'],
        importers: ['/directories/(actions)/saveEntityInventory.ts'],
    },
    {
        mock: 'editorNavigationMock.ts',
        sources: ['/components/admin/navigation'],
        importers: ['/AutomationFlowEditor.tsx', '/CmsPageForm.tsx'],
    },
    {
        mock: 'automationEditorActionsMock.ts',
        sources: ['/actions'],
        importers: ['/AutomationFlowEditor.tsx'],
    },
    {
        mock: 'cmsPageActionsMock.ts',
        sources: ['/actions'],
        importers: ['/CmsPageMarkdownEditor.tsx'],
    },
    {
        mock: 'operationCreateActionsMock.ts',
        sources: [
            '/entitiesActions',
            '/gardenDataActions',
            '/operationActions',
        ],
        importers: [
            '/OperationCreateModal.tsx',
            '/SelectEntity.tsx',
            '/SelectRaisedBed.tsx',
            '/SelectRaisedBedField.tsx',
        ],
    },
    {
        mock: 'scheduleTaskActionsMock.ts',
        sources: ['/operationActions'],
        importers: [
            '/AcceptOperationModal.tsx',
            '/AssignOperationModal.tsx',
            '/BulkPhotoOperationImportModal.tsx',
            '/FarmOperationsScheduleSection.tsx',
            '/OperationSwitchButton.tsx',
            '/RaisedBedOperationsScheduleSection.tsx',
        ],
    },
    {
        mock: 'raisedBedActionsMock.ts',
        sources: ['/raisedBedActions'],
        importers: [
            '/AbandonRaisedBedButton.tsx',
            '/MergeRaisedBedsForm.tsx',
            '/RaisedBedPhysicalIdInput.tsx',
        ],
    },
    {
        mock: 'savedDetailsActionsMock.ts',
        sources: ['/actions'],
        importers: ['/AdminGardenVisibilityToggle.tsx'],
    },
    {
        mock: 'plantingStatusActionsMock.ts',
        sources: [
            '/actions',
            '/raisedBedFieldsActions',
            '/selectedRaisedBedPlantingActions',
        ],
        importers: [
            '/AcceptRaisedBedFieldModal.tsx',
            '/AssignRaisedBedFieldModal.tsx',
            '/CancelRaisedBedFieldModal.tsx',
            '/RaisedBedFieldStatusDateChip.tsx',
            '/RaisedBedPlantingScheduleSection.tsx',
            '/RescheduleRaisedBedFieldModal.tsx',
            '/SelectedPlantingScheduleTaskRow.tsx',
            '/SproutedDateQuickAction.tsx',
            '/VerifyPlantingModal.tsx',
        ],
    },
    {
        mock: 'scheduleDayMock.ts',
        sources: ['@gredice/storage', '/scheduleData'],
        importers: [
            '/ScheduleDayOperationsSection.tsx',
            '/ScheduleDayPlantingsSection.tsx',
        ],
    },
    {
        mock: 'operationPageMock.ts',
        sources: [
            '@gredice/storage',
            '/lib/auth/auth',
            '/components/admin/navigation',
            '/components/admin/RelatedKnowledge',
        ],
        importers: ['/admin/operations/[operationId]/page.tsx'],
    },
    {
        mock: 'deliveryActionsMock.ts',
        sources: ['/actions'],
        importers: [
            '/delivery/requests/DeliveryRequestCancelButton.tsx',
            '/delivery/requests/DeliveryRequestSlotAction.tsx',
            '/delivery/requests/DeliveryRequestStatusAction.tsx',
            '/delivery/slots/BulkGenerateForm.tsx',
            '/delivery/slots/CreateTimeSlotForm.tsx',
            '/delivery/slots/EditTimeSlotCloseAtModal.tsx',
        ],
    },
    {
        mock: 'outletPagesMock.ts',
        sources: [
            '@gredice/storage',
            '/lib/auth/auth',
            '/components/admin/navigation',
            '/actions',
        ],
        importers: [
            '/admin/outlet/[offerId]/edit/page.tsx',
            '/admin/outlet/[offerId]/page.tsx',
            '/admin/outlet/create/page.tsx',
        ],
    },
    {
        mock: 'harvestTracePageMock.ts',
        sources: [
            '@gredice/storage',
            '/lib/auth/auth',
            '/components/admin/navigation',
            '/actions',
        ],
        importers: ['/admin/harvest-traces/[traceId]/page.tsx'],
    },
    {
        mock: 'notificationCreateActionsMock.ts',
        sources: ['/accountDataActions', '/notificationActions'],
        importers: ['/NotificationCreateModal.tsx'],
    },
    {
        mock: 'slackSettingsActionsMock.ts',
        sources: ['/notificationSettingsActions'],
        importers: ['/SlackChannelSettingForm.tsx'],
    },
    {
        mock: 'payoutAdminActionsMock.ts',
        sources: ['/payoutAdminActions'],
        importers: [
            '/farmers/payouts/ApprovePayoutForm.tsx',
            '/farmers/payouts/MarkAsPaidForm.tsx',
            '/farmers/prices/PriceForm.tsx',
        ],
    },
    {
        mock: 'peoplePagesMock.ts',
        sources: [
            '@gredice/storage',
            '/lib/auth/auth',
            '/components/admin/navigation',
            'next/cache',
        ],
        importers: [
            '/accounts/[accountId]/AccountSunflowersCard.tsx',
            '/admin/achievements/page.tsx',
            '/community-edits/[requestId]/page.tsx',
            '/surveys/SurveyDesignView.tsx',
            '/surveys/surveyResponseQuery.ts',
            '/surveys/SurveyWorkspaceShell.tsx',
        ],
    },
    {
        mock: 'peopleActionsMock.ts',
        sources: [
            '/accountReferralActions',
            '/achievementActions',
            '/actions',
            '/farmActions',
            '/sensorActions',
        ],
        importers: [
            '/accounts/[accountId]/AccountReferralsForm.tsx',
            '/admin/achievements/page.tsx',
            '/community-edits/[requestId]/page.tsx',
            '/farms/[farmId]/AssignFarmUserForm.tsx',
            '/farms/[farmId]/FarmSlackChannelForm.tsx',
            '/farms/[farmId]/FarmSnowAccumulationForm.tsx',
            '/occasions/AdventPhysicalGiftsCard.tsx',
            '/sensors/CreateSensorModal.tsx',
            '/surveys/SurveyDefinitionForm.tsx',
            '/surveys/SurveyDesignView.tsx',
            '/surveys/SurveyIndexView.tsx',
            '/surveys/SurveyPublishReview.tsx',
            '/surveys/SurveyResponseList.tsx',
        ],
    },
];

export function serverModuleMock(source: string, importer: string | undefined) {
    return serverModuleMocks.find(
        ({ sources, importers }) =>
            sources.some((name) => source.endsWith(name)) &&
            importers.some((name) => importer?.endsWith(name)),
    )?.mock;
}
