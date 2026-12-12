variable "inventory" {
  type = object({
    subscription        = string
    tenant              = string
    ruleset             = number
    status_hook         = number
    story_policy        = number
    play_policies       = map(number)
    upload_certificates = map(string)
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
  container    = "${local.group}/providers/Microsoft.Storage/storageAccounts/gredicetfstate/blobServices/default/containers/tfstate"
}

resource "azapi_resource" "actions" {
  type      = "Microsoft.ManagedIdentity/userAssignedIdentities@2024-11-30"
  parent_id = local.group
  name      = "gredice-infra-actions"
  location  = "northeurope"

  response_export_values = ["properties.clientId", "properties.principalId"]

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "github" {
  depends_on = [github_repository_environment_deployment_policy.main]
  type       = "Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2024-11-30"
  parent_id  = azapi_resource.actions.id
  name       = "github-infra-production"
  body = {
    properties = {
      issuer    = "https://token.actions.githubusercontent.com"
      audiences = ["api://AzureADTokenExchange"]
      subject   = "repo:gredice/gredice:environment:${github_repository_environment.infra.environment}"
    }
  }

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "grant" {
  for_each = {
    state = {
      scope = local.container
      role  = "ba92f5b4-2d11-453d-a403-e96b0029c9fe" # Storage Blob Data Contributor
    }
    email = {
      scope = "${local.subscription}/resourceGroups/shared-europe"
      role  = "acdd72a7-3385-48ef-bd42-f606fba81ae7" # Reader
    }
  }

  type      = "Microsoft.Authorization/roleAssignments@2022-04-01"
  parent_id = each.value.scope
  name      = uuidv5("url", "${each.value.scope}/${each.value.role}/${azapi_resource.actions.id}")
  body = {
    properties = {
      principalId      = azapi_resource.actions.output.properties.principalId
      principalType    = "ServicePrincipal"
      roleDefinitionId = "${local.subscription}/providers/Microsoft.Authorization/roleDefinitions/${each.value.role}"
    }
  }

  lifecycle { prevent_destroy = true }
}
