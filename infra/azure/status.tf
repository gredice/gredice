# Application data never shares the Terraform backend or its identities.
resource "azapi_resource" "status" {
  type      = "Microsoft.Storage/storageAccounts@2025-06-01"
  parent_id = azapi_resource.shared.id
  name      = "gredicestatus"
  location  = "northeurope"
  body = {
    kind = "StorageV2"
    sku  = { name = "Standard_LRS" }
    properties = {
      allowSharedKeyAccess        = false
      allowBlobPublicAccess       = false
      allowCrossTenantReplication = false
      minimumTlsVersion           = "TLS1_2"
      supportsHttpsTrafficOnly    = true
    }
  }

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "observations" {
  type      = "Microsoft.Storage/storageAccounts/tableServices/tables@2025-06-01"
  parent_id = "${azapi_resource.status.id}/tableServices/default"
  name      = "ServiceObservations"
  body      = { properties = {} }

  lifecycle { prevent_destroy = true }
}

locals {
  status_roles = {
    reader   = "76199698-9eea-4c19-bc75-cec21354c6b6" # Storage Table Data Reader
    writer   = "0a9a7e1f-b9d0-4cc4-a60d-0319b160aaa3" # Storage Table Data Contributor
    observer = "76199698-9eea-4c19-bc75-cec21354c6b6" # Independent Azure timer
  }
}

resource "azapi_resource" "status_identity" {
  for_each               = local.status_roles
  type                   = "Microsoft.ManagedIdentity/userAssignedIdentities@2024-11-30"
  parent_id              = azapi_resource.shared.id
  name                   = "gredice-status-${each.key}"
  location               = azapi_resource.status.location
  response_export_values = ["properties.clientId", "properties.principalId"]

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "status_federation" {
  for_each  = toset(["reader", "writer"])
  type      = "Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2024-11-30"
  parent_id = azapi_resource.status_identity[each.key].id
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

resource "azapi_resource" "status_grant" {
  for_each  = local.status_roles
  type      = "Microsoft.Authorization/roleAssignments@2022-04-01"
  parent_id = azapi_resource.observations.id
  name      = uuidv5("url", "${azapi_resource.observations.id}/${each.value}/${azapi_resource.status_identity[each.key].id}")
  body = {
    properties = {
      principalId      = azapi_resource.status_identity[each.key].output.properties.principalId
      principalType    = "ServicePrincipal"
      roleDefinitionId = "${local.subscription}/providers/Microsoft.Authorization/roleDefinitions/${each.value}"
    }
  }

  lifecycle { prevent_destroy = true }
}
