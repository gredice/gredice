resource "cloudflare_zone" "additional" {
  for_each = toset(["gredice.hr", "gredice.link"])
  account  = { id = var.inventory.account }
  name     = each.key
  type     = "full"
  paused   = false

  lifecycle { prevent_destroy = true }
}

import {
  for_each = var.inventory.additional_zones
  to       = cloudflare_zone.additional[each.key]
  id       = each.value
}

resource "cloudflare_dns_record" "additional" {
  for_each = var.inventory.additional_records
  zone_id  = cloudflare_zone.additional[each.value.zone].id
  name     = each.value.name
  type     = each.value.type
  content  = each.value.content
  ttl      = each.value.ttl
  proxied  = each.value.proxied
  priority = each.value.priority
  comment  = each.value.comment
  tags     = each.value.tags

  lifecycle {
    prevent_destroy = true
    precondition {
      condition     = each.value.name == each.value.zone || endswith(each.value.name, ".${each.value.zone}")
      error_message = "DNS name must belong to its selected zone."
    }
  }
}

import {
  for_each = var.inventory.additional_records
  to       = cloudflare_dns_record.additional[each.key]
  id       = "${var.inventory.additional_zones[each.value.zone]}/${each.value.id}"
}

resource "cloudflare_ruleset" "hr_redirects" {
  zone_id = cloudflare_zone.additional["gredice.hr"].id
  name    = "default"
  kind    = "zone"
  phase   = "http_request_dynamic_redirect"
  rules = [for redirect in [
    { match = "(http.host eq \"gredice.hr\") or (http.host eq \"www.gredice.hr\")", target = "www.gredice.com" },
    { match = "(http.host eq \"vrt.gredice.hr\")", target = "vrt.gredice.com" },
    ] : {
    action      = "redirect"
    description = "Redirect to a Different Domain [Template]"
    enabled     = true
    expression  = redirect.match
    action_parameters = {
      from_value = {
        status_code           = 301
        preserve_query_string = true
        target_url            = { expression = "concat(\"https://${redirect.target}\", http.request.uri.path)" }
      }
    }
  }]

  lifecycle { prevent_destroy = true }
}

import {
  to = cloudflare_ruleset.hr_redirects
  id = "zones/${var.inventory.additional_zones["gredice.hr"]}/${var.inventory.hr_redirects}"
}
