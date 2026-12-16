resource "azapi_resource" "prices" {
  type      = "Microsoft.Storage/storageAccounts@2025-06-01"
  parent_id = azapi_resource.shared.id
  name      = "grediceprices"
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

resource "azapi_resource" "price_container" {
  type      = "Microsoft.Storage/storageAccounts/blobServices/containers@2025-06-01"
  parent_id = "${azapi_resource.prices.id}/blobServices/default"
  name      = "published-price-lists"
  body      = { properties = { publicAccess = "None" } }

  lifecycle { prevent_destroy = true }
}

# Assign only on the CSV container. Publishers may create and verify blobs,
# but cannot replace or delete an earlier publication.
resource "azapi_resource" "price_publisher" {
  type      = "Microsoft.Authorization/roleDefinitions@2022-04-01"
  parent_id = azapi_resource.shared.id
  name      = uuidv5("url", "${azapi_resource.shared.id}/price-list-publisher")
  body = {
    properties = {
      roleName         = "Gredice price list publisher"
      type             = "CustomRole"
      assignableScopes = [azapi_resource.shared.id]
      permissions = [{
        actions = []
        dataActions = [
          "Microsoft.Storage/storageAccounts/blobServices/containers/blobs/read",
          "Microsoft.Storage/storageAccounts/blobServices/containers/blobs/add/action",
        ]
      }]
    }
  }

  lifecycle { prevent_destroy = true }
}

locals {
  price_roles = {
    www = "${local.subscription}/providers/Microsoft.Authorization/roleDefinitions/2a2b9908-6ea1-4ae2-8e65-a410df84e7d1"
    api = "${local.subscription}/providers/Microsoft.Authorization/roleDefinitions/${azapi_resource.price_publisher.name}"
    app = "${local.subscription}/providers/Microsoft.Authorization/roleDefinitions/${azapi_resource.price_publisher.name}"
  }
}

resource "azapi_resource" "price_identity" {
  for_each               = local.price_roles
  type                   = "Microsoft.ManagedIdentity/userAssignedIdentities@2024-11-30"
  parent_id              = azapi_resource.shared.id
  name                   = "gredice-price-${each.key}"
  location               = azapi_resource.prices.location
  response_export_values = ["properties.clientId", "properties.principalId"]

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "price_federation" {
  for_each  = azapi_resource.price_identity
  type      = "Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2024-11-30"
  parent_id = each.value.id
  name      = "vercel-${each.key}-production"
  body = {
    properties = {
      issuer    = "https://oidc.vercel.com/gredice"
      audiences = ["https://vercel.com/gredice"]
      subject   = "owner:gredice:project:${each.key}:environment:production"
    }
  }

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "price_grant" {
  for_each  = azapi_resource.price_identity
  type      = "Microsoft.Authorization/roleAssignments@2022-04-01"
  parent_id = azapi_resource.price_container.id
  name      = uuidv5("url", "${azapi_resource.price_container.id}/${local.price_roles[each.key]}/${each.value.id}")
  body = {
    properties = {
      principalId      = each.value.output.properties.principalId
      principalType    = "ServicePrincipal"
      roleDefinitionId = local.price_roles[each.key]
    }
  }

  lifecycle { prevent_destroy = true }
}
