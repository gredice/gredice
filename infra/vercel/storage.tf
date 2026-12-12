locals {
  environments = ["production", "preview", "development"]
  blob_clients = toset(["api", "app", "farm", "garden", "www"])
  marketplace = {
    checkly-gredice    = ["api", "app", "farm", "garden", "status", "storybook", "www"]
    gredice-silo       = ["api", "app"]
    plants-silo        = ["api", "app"]
    posthog-production = ["api", "app", "farm", "garden", "www"]
    storage            = ["api", "app", "farm", "garden", "www"]
  }
  connections = merge([
    for store, projects in local.marketplace : {
      for project in projects : "${store}/${project}" => { store = store, project = project }
    }
  ]...)
}

resource "vercel_blob_store" "assets" {
  for_each = toset(["gardens", "public"])
  name     = each.key
  access   = "public"
  region   = "iad1"

  lifecycle { prevent_destroy = true }
}

resource "vercel_blob_project_connection" "public" {
  for_each       = local.blob_clients
  blob_store_id  = vercel_blob_store.assets["public"].id
  project_id     = vercel_project.app[each.key].id
  environments   = local.environments
  env_var_prefix = "BLOB"

  lifecycle { prevent_destroy = true }
}

resource "vercel_edge_config" "flags" {
  for_each = toset(["garden-flags", "www-flags"])
  name     = each.key

  lifecycle { prevent_destroy = true }
}

# The Marketplace manages credentials and the integration-specific prefixes.
resource "vercel_marketplace_resource_connection" "service" {
  for_each     = local.connections
  resource_id  = var.inventory.stores[each.value.store]
  project_id   = vercel_project.app[each.value.project].id
  environments = local.environments

  lifecycle { prevent_destroy = true }
}
