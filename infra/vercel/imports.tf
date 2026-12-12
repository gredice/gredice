variable "inventory" {
  description = "Private identifiers for existing Gredice resources. Desired membership lives in projects.tf and storage.tf."
  type = object({
    team              = string
    drain             = string
    storybook_policy  = string
    projects          = map(string)
    stores            = map(string)
    connections       = map(string)
    neon_installation = object({ id = string, integration = string })
    flags             = map(object({ id = string, on = string, off = string }))
  })
}

import {
  for_each = var.inventory.projects
  to       = vercel_project.app[each.key]
  id       = "${var.inventory.team}/${each.value}"
}

import {
  for_each = var.inventory.projects
  to       = vercel_project_deployment_retention.app[each.key]
  id       = "${var.inventory.team}/${each.value}"
}

import {
  for_each = { for domain, project in local.domains : domain => project if contains(keys(var.inventory.projects), project) }
  to       = vercel_project_domain.site[each.key]
  id       = "${var.inventory.team}/${var.inventory.projects[each.value]}/${each.key}"
}

import {
  for_each = setintersection(local.analytics, keys(var.inventory.projects))
  to       = vercel_project_web_analytics.site[each.key]
  id       = "${var.inventory.team}/${var.inventory.projects[each.key]}"
}

import {
  for_each = toset(["gardens", "public"])
  to       = vercel_blob_store.assets[each.key]
  id       = "${var.inventory.team}/${var.inventory.stores[each.key]}"
}

import {
  for_each = toset([for project in local.blob_clients : project if contains(keys(var.inventory.connections), "public/${project}")])
  to       = vercel_blob_project_connection.public[each.key]
  id       = "${var.inventory.team}/${var.inventory.stores["public"]}/${var.inventory.connections["public/${each.key}"]}"
}

import {
  for_each = toset(["garden-flags", "www-flags"])
  to       = vercel_edge_config.flags[each.key]
  id       = "${var.inventory.team}/${var.inventory.stores[each.key]}"
}

import {
  for_each = { for key, link in local.connections : key => link if contains(keys(var.inventory.connections), key) }
  to       = vercel_marketplace_resource_connection.service[each.key]
  id       = "${var.inventory.team}/${var.inventory.stores[each.value.store]}/${var.inventory.connections[each.key]}"
}
