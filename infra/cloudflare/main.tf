variable "inventory" {
  description = "Reviewed snapshot from inventory.mjs. Never use live API results as desired DNS configuration."
  type = object({
    account          = string
    zone             = string
    bucket_class     = string
    min_tls          = optional(string)
    ciphers          = optional(list(string))
    additional_zones = map(string)
    hr_redirects     = string
    additional_records = map(object({
      zone     = string
      id       = string
      name     = string
      type     = string
      content  = string
      ttl      = number
      proxied  = bool
      priority = optional(number)
      comment  = optional(string)
      tags     = optional(list(string))
    }))
    records = map(object({
      id       = string
      name     = string
      type     = string
      content  = string
      ttl      = number
      proxied  = bool
      priority = optional(number)
      comment  = optional(string)
      tags     = optional(list(string))
    }))
  })
}

resource "cloudflare_zone" "gredice" {
  account = { id = var.inventory.account }
  name    = "gredice.com"
  type    = "full"
  paused  = false

  lifecycle { prevent_destroy = true }
}

import {
  to = cloudflare_zone.gredice
  id = var.inventory.zone
}

resource "cloudflare_r2_bucket" "cdn" {
  account_id    = var.inventory.account
  name          = "gredice-cdn"
  jurisdiction  = "eu"
  storage_class = var.inventory.bucket_class

  # R2 imports leave force_destroy unset. Its default is false and an
  # explicit false would add an update to an otherwise import-only plan.
  lifecycle { prevent_destroy = true }
}

import {
  to = cloudflare_r2_bucket.cdn
  id = "${var.inventory.account}/gredice-cdn/eu"
}

resource "cloudflare_r2_custom_domain" "cdn" {
  account_id   = var.inventory.account
  bucket_name  = cloudflare_r2_bucket.cdn.name
  jurisdiction = "eu"
  zone_id      = cloudflare_zone.gredice.id
  domain       = "cdn.gredice.com"
  enabled      = true
  min_tls      = var.inventory.min_tls
  ciphers      = var.inventory.ciphers

  lifecycle { prevent_destroy = true }
}

import {
  to = cloudflare_r2_custom_domain.cdn
  id = "${var.inventory.account}/gredice-cdn/cdn.gredice.com/eu"
}
