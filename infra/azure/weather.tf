# Stage the Table Storage migration separately from adopting existing email.
# Enable through a reviewed change once the application identity is ready.
locals {
  weather_enabled = false
  weather_tables  = toset(["WeatherHistory"])
}

resource "azapi_resource" "weather" {
  count     = local.weather_enabled ? 1 : 0
  type      = "Microsoft.Storage/storageAccounts@2025-06-01"
  parent_id = azapi_resource.shared.id
  name      = "grediceweather"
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

resource "azapi_resource" "weather_table" {
  for_each  = local.weather_enabled ? local.weather_tables : toset([])
  type      = "Microsoft.Storage/storageAccounts/tableServices/tables@2025-06-01"
  parent_id = "${azapi_resource.weather[0].id}/tableServices/default"
  name      = each.key
  body      = { properties = {} }

  lifecycle { prevent_destroy = true }
}

# Only the API cron appends. Admin queries history directly as a reader.
locals {
  weather_roles = {
    api-reader = { project = "api", role = "76199698-9eea-4c19-bc75-cec21354c6b6" }
    api-writer = { project = "api", role = "0a9a7e1f-b9d0-4cc4-a60d-0319b160aaa3" }
    app-reader = { project = "app", role = "76199698-9eea-4c19-bc75-cec21354c6b6" }
  }
}

resource "azapi_resource" "weather_identity" {
  for_each               = local.weather_enabled ? local.weather_roles : {}
  type                   = "Microsoft.ManagedIdentity/userAssignedIdentities@2024-11-30"
  parent_id              = azapi_resource.shared.id
  name                   = "gredice-weather-${each.key}"
  location               = azapi_resource.weather[0].location
  response_export_values = ["properties.clientId", "properties.principalId"]

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "weather_federation" {
  for_each  = azapi_resource.weather_identity
  type      = "Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2024-11-30"
  parent_id = each.value.id
  name      = "vercel-${local.weather_roles[each.key].project}-production"
  body = {
    properties = {
      issuer    = "https://oidc.vercel.com/gredice"
      audiences = ["https://vercel.com/gredice"]
      subject   = "owner:gredice:project:${local.weather_roles[each.key].project}:environment:production"
    }
  }

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "weather_grant" {
  for_each  = azapi_resource.weather_identity
  type      = "Microsoft.Authorization/roleAssignments@2022-04-01"
  parent_id = azapi_resource.weather_table["WeatherHistory"].id
  name      = uuidv5("url", "${azapi_resource.weather_table["WeatherHistory"].id}/${local.weather_roles[each.key].role}/${each.value.id}")
  body = {
    properties = {
      principalId      = each.value.output.properties.principalId
      principalType    = "ServicePrincipal"
      roleDefinitionId = "${local.subscription}/providers/Microsoft.Authorization/roleDefinitions/${local.weather_roles[each.key].role}"
    }
  }

  lifecycle { prevent_destroy = true }
}
