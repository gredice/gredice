# The existing account disables anonymous and shared-key access. Keep the
# News identity, data role and retention separate from the price archive.
resource "azapi_resource" "news_container" {
  type      = "Microsoft.Storage/storageAccounts/blobServices/containers@2025-06-01"
  parent_id = "${azapi_resource.prices.id}/blobServices/default"
  name      = "published-news"
  body      = { properties = { publicAccess = "None" } }

  lifecycle { prevent_destroy = true }
}

# Azure supports only one management policy per account. Keep any future
# rules in this resource and restrict each to its own container prefix.
resource "azapi_resource" "news_retention" {
  type      = "Microsoft.Storage/storageAccounts/managementPolicies@2025-06-01"
  parent_id = azapi_resource.prices.id
  name      = "default"
  body = {
    properties = {
      policy = {
        rules = [{
          name    = "expire-news-v1"
          enabled = true
          type    = "Lifecycle"
          definition = {
            filters = {
              blobTypes   = ["blockBlob"]
              prefixMatch = ["${azapi_resource.news_container.name}/v1/"]
            }
            actions = {
              baseBlob = { delete = { daysAfterModificationGreaterThan = 30 } }
            }
          }
        }]
      }
    }
  }

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "news_identity" {
  type                   = "Microsoft.ManagedIdentity/userAssignedIdentities@2024-11-30"
  parent_id              = azapi_resource.shared.id
  name                   = "gredice-news-publisher"
  location               = azapi_resource.prices.location
  response_export_values = ["properties.clientId", "properties.principalId"]

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "news_federation" {
  type      = "Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2024-11-30"
  parent_id = azapi_resource.news_identity.id
  name      = "vercel-news-production"
  body = {
    properties = {
      issuer    = "https://oidc.vercel.com/gredice"
      audiences = ["https://vercel.com/gredice"]
      subject   = "owner:gredice:project:news:environment:production"
    }
  }

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "news_publisher" {
  type      = "Microsoft.Authorization/roleDefinitions@2022-04-01"
  parent_id = azapi_resource.shared.id
  name      = uuidv5("url", "${azapi_resource.shared.id}/news-publisher")
  body = {
    properties = {
      roleName         = "Gredice published News cache"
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

resource "azapi_resource" "news_grant" {
  type      = "Microsoft.Authorization/roleAssignments@2022-04-01"
  parent_id = azapi_resource.news_container.id
  name      = uuidv5("url", "${azapi_resource.news_container.id}/${azapi_resource.news_publisher.name}/${azapi_resource.news_identity.id}")
  body = {
    properties = {
      principalId      = azapi_resource.news_identity.output.properties.principalId
      principalType    = "ServicePrincipal"
      roleDefinitionId = "${local.subscription}/providers/Microsoft.Authorization/roleDefinitions/${azapi_resource.news_publisher.name}"
    }
  }

  lifecycle { prevent_destroy = true }
}
