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
