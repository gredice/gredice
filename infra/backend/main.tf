# The state store is managed separately from application infrastructure.
variable "inventory" {
  type = object({
    subscription = string
    assignment   = string
    operator     = string
  })
}

provider "azapi" {
  subscription_id            = var.inventory.subscription
  skip_provider_registration = true
  disable_default_output     = true
}

locals {
  subscription = "/subscriptions/${var.inventory.subscription}"
  group        = "${local.subscription}/resourceGroups/gredice-tfstate"
  storage      = "${local.group}/providers/Microsoft.Storage/storageAccounts/gredicetfstate"
  container    = "${local.storage}/blobServices/default/containers/tfstate"
}

resource "azapi_resource" "group" {
  type      = "Microsoft.Resources/resourceGroups@2024-03-01"
  parent_id = local.subscription
  name      = "gredice-tfstate"
  location  = "westeurope"

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "storage" {
  type      = "Microsoft.Storage/storageAccounts@2025-06-01"
  parent_id = azapi_resource.group.id
  name      = "gredicetfstate"
  location  = "northeurope"
  body = {
    kind = "StorageV2"
    sku  = { name = "Standard_LRS" }
    properties = {
      accessTier                  = "Hot"
      allowBlobPublicAccess       = false
      allowCrossTenantReplication = false
      allowSharedKeyAccess        = false
      minimumTlsVersion           = "TLS1_2"
      supportsHttpsTrafficOnly    = true
    }
  }

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "blobs" {
  type      = "Microsoft.Storage/storageAccounts/blobServices@2025-06-01"
  parent_id = azapi_resource.storage.id
  name      = "default"
  body = {
    properties = {
      isVersioningEnabled            = true
      deleteRetentionPolicy          = { enabled = true, days = 30 }
      containerDeleteRetentionPolicy = { enabled = true, days = 30 }
    }
  }

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "state" {
  type      = "Microsoft.Storage/storageAccounts/blobServices/containers@2025-06-01"
  parent_id = azapi_resource.blobs.id
  name      = "tfstate"
  body      = { properties = { publicAccess = "None" } }

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "operator" {
  type      = "Microsoft.Authorization/roleAssignments@2022-04-01"
  parent_id = azapi_resource.state.id
  name      = var.inventory.assignment
  body = {
    properties = {
      principalId   = var.inventory.operator
      principalType = "User"
      # Storage Blob Data Contributor, scoped to this container.
      roleDefinitionId = "${local.subscription}/providers/Microsoft.Authorization/roleDefinitions/ba92f5b4-2d11-453d-a403-e96b0029c9fe"
    }
  }

  lifecycle { prevent_destroy = true }
}
