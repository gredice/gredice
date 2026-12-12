locals {
  # Cloudflare shows an automatic TTL as 1. The CDN record belongs to R2.
  web = {
    "A/gredice.com"                   = { content = "76.76.21.21", ttl = 1 }
    "CNAME/api.gredice.com"           = { content = "cname.vercel-dns.com", ttl = 1 }
    "CNAME/app.gredice.com"           = { content = "cname.vercel-dns.com", ttl = 1 }
    "CNAME/dostava.gredice.com"       = { content = "cname.vercel-dns.com", ttl = 1 }
    "CNAME/farma.gredice.com"         = { content = "cname.vercel-dns.com", ttl = 1 }
    "CNAME/novosti.gredice.com"       = { content = "b159a6216f5c9b94.vercel-dns-016.com", ttl = 600 }
    "CNAME/*.preview.gredice.com"     = { content = "cname.vercel-dns.com", ttl = 1 }
    "CNAME/status.gredice.com"        = { content = "9871f3de0c0dc54c.vercel-dns-016.com", ttl = 600 }
    "CNAME/storybook.dev.gredice.com" = { content = "b8c74592d6720e72.vercel-dns-016.com", ttl = 600 }
    "CNAME/vrt.gredice.com"           = { content = "cname.vercel-dns.com", ttl = 1 }
    "CNAME/www.gredice.com"           = { content = "cname.vercel-dns.com", ttl = 1 }
  }
}

resource "cloudflare_dns_record" "record" {
  for_each = var.inventory.records
  zone_id  = cloudflare_zone.gredice.id
  name     = each.value.name
  type     = each.value.type
  content  = try(local.web[each.key].content, each.value.content)
  ttl      = try(local.web[each.key].ttl, each.value.ttl)
  proxied  = contains(keys(local.web), each.key) ? false : each.value.proxied
  priority = each.value.priority
  comment  = each.value.comment
  tags     = each.value.tags

  lifecycle {
    prevent_destroy = true
    precondition {
      condition     = length(setsubtract(keys(local.web), keys(var.inventory.records))) == 0
      error_message = "The snapshot is missing expected Gredice hostnames. Check scope and pagination."
    }
  }
}

import {
  for_each = var.inventory.records
  to       = cloudflare_dns_record.record[each.key]
  id       = "${var.inventory.zone}/${each.value.id}"
}
