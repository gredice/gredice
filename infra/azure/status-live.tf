# The live feed never uses the probe or observer identities. System pulses and
# replay markers share a partition for atomic commits. Domain snapshots are
# published by a separate scheduled job with no system write access.
locals {
  live_tables = {
    system = "LiveSystemActivity"
    domain = "LiveDomainActivity"
  }
  live_grants = {
    reader-system     = { identity = "reader", table = "system", role = "reader" }
    reader-domain     = { identity = "reader", table = "domain", role = "reader" }
    writer-system     = { identity = "writer", table = "system", role = "writer" }
    checkpoint-domain = { identity = "checkpoint", table = "domain", role = "writer" }
  }
}

resource "azapi_resource" "status_live_table" {
  for_each  = local.live_tables
  type      = "Microsoft.Storage/storageAccounts/tableServices/tables@2025-06-01"
  parent_id = "${azapi_resource.status.id}/tableServices/default"
  name      = each.value
  body      = { properties = {} }

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "status_live_identity" {
  for_each               = toset(["reader", "writer", "checkpoint"])
  type                   = "Microsoft.ManagedIdentity/userAssignedIdentities@2024-11-30"
  parent_id              = azapi_resource.shared.id
  name                   = "gredice-status-live-${each.key}"
  location               = azapi_resource.status.location
  response_export_values = ["properties.clientId", "properties.principalId"]

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "status_live_federation" {
  for_each  = azapi_resource.status_live_identity
  type      = "Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2024-11-30"
  parent_id = each.value.id
  name      = "vercel-status-production"
  body = {
    properties = {
      issuer    = "https://oidc.vercel.com/gredice"
      audiences = ["https://vercel.com/gredice"]
      subject   = "owner:gredice:project:status:environment:production"
    }
  }

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "status_live_grant" {
  for_each  = local.live_grants
  type      = "Microsoft.Authorization/roleAssignments@2022-04-01"
  parent_id = azapi_resource.status_live_table[each.value.table].id
  name      = uuidv5("url", "${azapi_resource.status_live_table[each.value.table].id}/${local.status_roles[each.value.role]}/${azapi_resource.status_live_identity[each.value.identity].id}")
  body = {
    properties = {
      principalId      = azapi_resource.status_live_identity[each.value.identity].output.properties.principalId
      principalType    = "ServicePrincipal"
      roleDefinitionId = "${local.subscription}/providers/Microsoft.Authorization/roleDefinitions/${local.status_roles[each.value.role]}"
    }
  }

  lifecycle { prevent_destroy = true }
}
