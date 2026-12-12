resource "azapi_resource" "status_email" {
  type      = "Microsoft.Insights/actionGroups@2023-01-01"
  parent_id = azapi_resource.shared.id
  name      = "gredice-status"
  location  = "global"
  body = {
    properties = {
      groupShortName = "Gredice"
      enabled        = true
      emailReceivers = [{
        name                 = "Availability"
        emailAddress         = var.inventory.status_email
        useCommonAlertSchema = true
      }]
    }
  }

  lifecycle { prevent_destroy = true }
}

module "status_alert" {
  for_each        = toset(["www", "garden", "farm", "app", "storybook", "api", "heartbeat"])
  source          = "./status-alert"
  group_id        = azapi_resource.shared.id
  observer_id     = azapi_resource.status_identity["observer"].id
  action_group_id = azapi_resource.status_email.id
  table_url       = "https://${azapi_resource.status.name}.table.core.windows.net/${azapi_resource.observations.name}"
  partition       = each.key
  heartbeat       = each.key == "heartbeat"
  depends_on      = [azapi_resource.status_grant["observer"]]
}
