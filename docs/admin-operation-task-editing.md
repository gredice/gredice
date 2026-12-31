# Admin operation task editing

The operation detail page at `/admin/operations/[operationId]` separates the
catalogue definition (image, description, duration, customer price, farm price,
and customer price minus farm price) from the individual task and its location.
Farm prices prefer the entity-specific price, then the farm's operation default.
Missing prices are shown as unknown; profit is available only when both prices
are in EUR.

The task card's pencil opens an administrator-only editor in every task state,
including verified, blocked, failed, and canceled tasks. It edits the operation
definition, acceptance, assigned farm users, scheduling and lifecycle dates,
customer note, and outcome details. Changing status prefills the corresponding
dates, and returning to new/planned clears completion and verification dates.
Date inputs use the administrator's browser timezone; stored values remain UTC.
00:00 in "Zakazano za" means the whole day and is stored as midnight UTC of that
day, like a task planned for a day in the schedule or bought by a customer.
Untouched dates retain their original precision.
Accepted tasks require at least one assigned user.

Cancelling has its own button, "Otkaži operaciju", next to the pencil. It appears
for new, planned, failed, and blocked tasks, as in the schedule, and offers the same
refund and notice choices. The editor therefore does not offer "Otkazano", and
`updateOperationTaskAdminAction` refuses a change into canceled, unless the task is
already canceled. A canceled task can still be corrected or reopened. To cancel a
finished task, set it back to planned first.

A task is refunded at most once. Reopening a canceled task leaves an earlier refund
with the customer, and the editor says so when the status changes. The next
cancellation then returns nothing, even if the price has changed, and its message
names no amount. The same holds for a sowing that came back because its cancellation
or its "Nije proklijala" status was deleted from the bed's history, also after it was
moved to another field or bed. A farm's own task has no customer, so its dialog offers
no refund and a notice only to the farm.

The description card has an icon-only pencil for completion notes and photos.
On this detail page, administrators can edit evidence in every state, including
photos after verification. The schedule's existing restricted evidence editor
keeps its existing behavior.

Task corrections are serialized with normal schedule mutations and recorded as
append-only `operation.admin.update` events. Current administrator authorization,
rendered task version, operation target constraints, and newly assigned users'
farm membership are checked inside the transaction. Historical assignees can
remain after leaving the farm. Original completion and verification event IDs
are retained for date-only corrections. Changing acceptance or status is an
administrative correction; it does not issue refunds or send workflow
notifications. Entering completed still applies the existing selected-planting
verification behavior once. Reclosing a reopened transplant or removal task
recognizes the prior physical effect. Reopening a task does not reverse a
physical planting lifecycle change or a prior payout.

Operation aggregates, list sorting/filtering, completion date reports, schedule
reads, and bed photo projections include the corrected task state. Schedule caches are invalidated after the transaction commits; the admin
pages showing the task are revalidated. A stale save keeps the draft open and
requires reopening the editor with the latest task version.

The admin schedule sends one request to approve, assign, reschedule, or cancel
the selected tasks for a day, farm, or raised bed. The server validates up to
1,000 distinct tasks per request and applies the same version checks, locks,
assignment rules, refunds, and notifications as the individual actions. Each
task has its own result. On partial failure, the dialog reports the affected
count and the schedule removes the optimistic changes for failed tasks. Queued
edits use the committed versions returned for successful tasks.
The `/admin/schedule` route allows up to 300 seconds for bulk server action requests.

Validation:

```bash
pnpm --filter @gredice/storage test:node operationTaskAdministrationRepo.node.spec.ts operationsRepo.node.spec.ts scheduleTaskSubmissionsRepo.node.spec.ts gardenDiaryRescheduleRepo.node.spec.ts
pnpm --filter app exec node --import tsx --test --conditions=react-server app/admin/operations/operationTaskAdminModel.unit.ts
pnpm --filter app exec node --experimental-test-module-mocks --import tsx --test --conditions=react-server "app/(actions)/operationTaskAdminActions.unit.ts" "app/(actions)/operationActionsCancel.unit.ts"
pnpm --filter app exec playwright test OperationTaskAdminEditModal.spec.tsx OperationCompletionEvidenceEditModal.spec.tsx operation-cancel-button.spec.tsx
```
