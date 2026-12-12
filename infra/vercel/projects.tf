provider "vercel" {
  team = "gredice"
}

locals {
  projects = {
    api = {
      domain        = "api.gredice.com"
      build_command = "pnpm --filter api build && if [ \"$VERCEL_ENV\" = \"production\" ]; then pnpm --filter @gredice/storage migrate:deploy; else echo \"Skipping migrations for $VERCEL_ENV\"; fi"
    }
    app      = { domain = "app.gredice.com" }
    delivery = { domain = "dostava.gredice.com", region = "iad1", protected_sourcemaps = true, git_deployments = true }
    farm     = { domain = "farma.gredice.com" }
    garden   = { domain = "vrt.gredice.com" }
    news     = { domain = "novosti.gredice.com", git_deployments = true }
    status   = { domain = "status.gredice.com", git_deployments = true }
    storybook = {
      domain           = "storybook.dev.gredice.com"
      framework        = null
      build_command    = "pnpm build"
      dev_command      = "pnpm dev"
      output_directory = "storybook-static"
      git_deployments  = true
    }
    www = { domain = "www.gredice.com" }
  }
  domains = merge(
    { for name, project in local.projects : project.domain => name },
    { "gredice.com" = "www" }
  )
  analytics = toset(["api", "app", "farm", "garden", "status", "storybook", "www"])
}

resource "vercel_project" "app" {
  for_each = local.projects

  name             = each.key
  root_directory   = "apps/${each.key}"
  node_version     = "26.x"
  framework        = try(each.value.framework, "nextjs")
  build_command    = try(each.value.build_command, null)
  dev_command      = try(each.value.dev_command, null)
  output_directory = try(each.value.output_directory, null)

  git_repository = {
    type              = "github"
    repo              = "gredice/gredice"
    production_branch = "main"
  }
  git_provider_options = try(each.value.git_deployments, false) ? { create_deployments = true } : null
  git_comments = {
    on_commit       = false
    on_pull_request = true
  }
  git_fork_protection = true
  git_lfs             = false

  auto_assign_custom_domains                        = true
  automatically_expose_system_environment_variables = true
  build_machine_type                                = "standard"
  customer_success_code_visibility                  = false
  directory_listing                                 = false
  enable_affected_projects_deployments              = true
  enable_preview_feedback                           = false
  enable_production_feedback                        = false
  on_demand_concurrent_builds                       = false
  preview_deployments_disabled                      = true
  prioritise_production_builds                      = true
  protected_sourcemaps                              = try(each.value.protected_sourcemaps, false)
  skew_protection                                   = "12 hours"
  resource_config = {
    fluid                    = true
    function_default_regions = [try(each.value.region, "fra1")]
  }

  oidc_token_config     = { issuer_mode = "team" }
  passport              = { enabled = false }
  vercel_authentication = { deployment_type = "standard_protection_new" }

  trusted_sources = each.key == "storybook" ? {
    external_sources = [{
      issuer = "https://token.actions.githubusercontent.com"
      label  = "GitHub Actions Storybook production verification"
      claims = {
        aud                 = ["urn:gredice:storybook:deployment-verification"]
        environment         = ["storybook-production"]
        event_name          = ["workflow_run"]
        ref                 = ["refs/heads/main"]
        repository          = ["gredice/gredice"]
        repository_id       = ["857873906"]
        repository_owner_id = ["181670779"]
        workflow_ref        = ["gredice/gredice/.github/workflows/storybook-production.yml@refs/heads/main"]
      }
      to = { slugs = ["production"] }
    }]
  } : null

  lifecycle { prevent_destroy = true }
}

resource "vercel_project_domain" "site" {
  for_each             = local.domains
  project_id           = vercel_project.app[each.value].id
  domain               = each.key
  redirect             = each.key == "gredice.com" ? "www.gredice.com" : null
  redirect_status_code = each.key == "gredice.com" ? 308 : null

  lifecycle { prevent_destroy = true }
}

resource "vercel_project_web_analytics" "site" {
  for_each   = local.analytics
  project_id = vercel_project.app[each.key].id

  lifecycle { prevent_destroy = true }
}

resource "vercel_project_deployment_retention" "app" {
  for_each              = local.projects
  project_id            = vercel_project.app[each.key].id
  expiration_preview    = "1m"
  expiration_production = "1m"
  expiration_canceled   = "1m"
  expiration_errored    = "1m"

  lifecycle { prevent_destroy = true }
}
