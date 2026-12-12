locals {
  garden_flags = {
    enableGardenWebGpu                 = "Test the native WebGPU garden renderer with WebGL 2 fallback."
    enableAdventCalendarDateSimulation = "Preview an isolated Advent calendar using the Debug HUD clock."
    enableGardenAvatar                 = "Enable the experimental walkable gardener with POV and third-person cameras."
    enableAdventCalendarRedesign       = "Show the Zimski vrt Advent calendar design."
    enableRaisedBedNotificationBubbles = "Show prioritized notification bubbles above raised beds in Garden."
    enableOutletGardenCommerce         = "Allow signed-in customers to choose a garden field and hold an Outlet seedling directly from the 3D or list experience."
    enableOutletGarden                 = "Expose the 3D Outlet garden route and teleport entry with an immediate production rollback."
  }

  # A paused Vercel flag can still serve the On variant. Keep both outcomes.
  paused_on = {
    production  = ["enableAdventCalendarRedesign", "enableOutletGarden", "enableOutletGardenCommerce"]
    preview     = ["enableOutletGarden", "enableOutletGardenCommerce"]
    development = ["enableAdventCalendarRedesign", "enableRaisedBedNotificationBubbles", "enableOutletGarden", "enableOutletGardenCommerce"]
  }
  rollouts = {
    for key in keys(local.garden_flags) : key => {
      for env, paused in local.paused_on : env => {
        enabled             = false
        default_variant_id  = env == "development" && contains(paused, key) ? var.inventory.flags[key].on : var.inventory.flags[key].off
        disabled_variant_id = contains(paused, key) ? var.inventory.flags[key].on : var.inventory.flags[key].off
      }
    }
  }
}

resource "vercel_feature_flag_definition" "garden" {
  for_each    = local.garden_flags
  project_id  = vercel_project.app["garden"].id
  key         = each.key
  description = each.value
  kind        = "boolean"
  variant = [
    { id = var.inventory.flags[each.key].off, label = "Off", description = "not enabled", value_bool = false },
    { id = var.inventory.flags[each.key].on, label = "On", description = "enabled", value_bool = true },
  ]

  lifecycle { prevent_destroy = true }
}

resource "vercel_feature_flag_config" "garden" {
  for_each    = local.rollouts
  project_id  = vercel_project.app["garden"].id
  flag_id     = vercel_feature_flag_definition.garden[each.key].id
  production  = each.value.production
  preview     = each.value.preview
  development = each.value.development

  lifecycle { prevent_destroy = true }
}

import {
  for_each = local.garden_flags
  to       = vercel_feature_flag_definition.garden[each.key]
  id       = "${var.inventory.team}/${var.inventory.projects["garden"]}/${var.inventory.flags[each.key].id}"
}

import {
  for_each = local.garden_flags
  to       = vercel_feature_flag_config.garden[each.key]
  id       = "${var.inventory.team}/${var.inventory.projects["garden"]}/${var.inventory.flags[each.key].id}"
}
