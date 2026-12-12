resource "vercel_firewall_config" "delivery" {
  project_id = vercel_project.app["delivery"].id
  enabled    = true

  rules {
    rule {
      name        = "Delivery quote API limiter"
      description = "Rate limit delivery quote API to 10 requests per 60 seconds per IP using rate_limit_api_id"
      active      = true
      condition_group = [{
        conditions = [{ type = "rate_limit_api_id", op = "eq", value = "delivery-quote" }]
      }]
      action = {
        action = "rate_limit"
        rate_limit = {
          action = "deny"
          algo   = "fixed_window"
          keys   = ["ip"]
          limit  = 10
          window = 60
        }
      }
    }
  }

  lifecycle { prevent_destroy = true }
}

import {
  to = vercel_firewall_config.delivery
  id = "${var.inventory.team}/${var.inventory.projects["delivery"]}"
}
