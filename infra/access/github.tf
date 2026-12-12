provider "github" {
  owner = "gredice"
}

resource "github_repository_environment" "infra" {
  repository          = "gredice"
  environment         = "infra-production"
  can_admins_bypass   = false
  prevent_self_review = false

  reviewers {
    users = [643171] # AleksandarDev
  }

  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }

  lifecycle { prevent_destroy = true }
}

resource "github_repository_environment_deployment_policy" "main" {
  repository     = github_repository_environment.infra.repository
  environment    = github_repository_environment.infra.environment
  branch_pattern = "main"

  lifecycle { prevent_destroy = true }
}

resource "github_actions_environment_variable" "azure" {
  for_each = {
    AZURE_CLIENT_ID       = azapi_resource.actions.output.properties.clientId
    AZURE_SUBSCRIPTION_ID = var.inventory.subscription
    AZURE_TENANT_ID       = var.inventory.tenant
  }
  repository    = github_repository_environment.infra.repository
  environment   = github_repository_environment.infra.environment
  variable_name = each.key
  value         = each.value
}
