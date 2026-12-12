import {
  to = vercel_oidc_federation_policy.storybook
  id = "${var.inventory.team}/${var.inventory.storybook_policy}"
}

resource "vercel_oidc_federation_policy" "storybook" {
  name       = "github-storybook-production"
  client     = "vercel"
  issuer_url = "https://token.actions.githubusercontent.com"
  commands   = ["deploy", "promote"]
  resources  = { project_ids = [vercel_project.app["storybook"].id] }
  claims = [
    for claim in [
      ["aud", "https://github.com/gredice"],
      ["repository", "gredice/gredice"],
      ["repository_id", "857873906"],
      ["repository_owner_id", "181670779"],
      ["ref", "refs/heads/main"],
      ["environment", "storybook-production"],
      ["event_name", "workflow_run"],
      ["workflow_ref", "gredice/gredice/.github/workflows/storybook-production.yml@refs/heads/main"],
      ] : {
      name   = claim[0]
      values = [{ value = claim[1], wildcards = false }]
    }
  ]

  lifecycle { prevent_destroy = true }
}

import {
  to = vercel_log_drain.live
  id = "${var.inventory.team}/${var.inventory.drain}"
}

resource "vercel_log_drain" "live" {
  name            = "Gredice live pulse"
  delivery_format = "json"
  endpoint        = "https://status.gredice.com/api/live/ingest/vercel"
  environments    = ["production"]
  project_ids     = [for name, project in vercel_project.app : project.id if name != "status"]
  sources         = ["build", "edge", "external", "firewall", "lambda", "redirect", "static"]
  headers         = {}
  sampling_rules  = [{ environment = "production", rate = 0.1 }]

  lifecycle { prevent_destroy = true }
}
