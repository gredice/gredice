resource "posthog_dashboard" "analytics" {
  for_each    = var.inventory.dashboards
  project_id  = posthog_project.production.id
  name        = each.value.name
  description = each.value.description
  tags        = each.value.tags
  pinned      = each.value.pinned
  deleted     = false

  lifecycle { prevent_destroy = true }
}

import {
  for_each = var.inventory.dashboards
  to       = posthog_dashboard.analytics[each.key]
  id       = "${var.inventory.project}/${each.key}"
}

resource "posthog_insight" "analytics" {
  for_each      = var.inventory.insights
  project_id    = posthog_project.production.id
  name          = each.value.name
  description   = each.value.description
  tags          = each.value.tags
  query_json    = each.value.query_json
  dashboard_ids = [for key in each.value.dashboards : posthog_dashboard.analytics[key].id]
  deleted       = false

  lifecycle { prevent_destroy = true }
}

import {
  for_each = var.inventory.insights
  to       = posthog_insight.analytics[each.key]
  id       = "${var.inventory.project}/${each.key}"
}

# Layouts are authoritative for all tiles. Never import a partial dashboard.
resource "posthog_dashboard_layout" "analytics" {
  for_each     = var.inventory.dashboards
  project_id   = posthog_project.production.id
  dashboard_id = posthog_dashboard.analytics[each.key].id
  tiles = [for tile in each.value.tiles : {
    insight_id       = posthog_insight.analytics[tile.insight].id
    color            = tile.color
    layouts_json     = tile.layouts_json
    show_description = tile.show_description
  }]

  lifecycle {
    prevent_destroy = true
    precondition {
      condition = length(each.value.tiles) > 0 && toset([for tile in each.value.tiles : tile.insight]) == toset([
        for id, insight in var.inventory.insights : id if contains(insight.dashboards, each.key)
      ])
      error_message = "Review dashboard membership and layouts together."
    }
  }
}

import {
  for_each = var.inventory.dashboards
  to       = posthog_dashboard_layout.analytics[each.key]
  id       = "${var.inventory.project}/${each.key}"
}
