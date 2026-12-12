variable "inventory" {
  type = object({
    checks  = map(string)
    channel = number
    email   = string
  })
}

locals {
  checks = {
    api       = { label = "API", host = "api" }
    app       = { label = "app", host = "app", path = "admin", expected = "401", should_fail = true }
    farma     = { label = "farma", host = "farma" }
    storybook = { label = "Storybook", host = "storybook.dev" }
    vrt       = { label = "vrt", host = "vrt" }
    www       = { label = "www", host = "www" }
  }
}

import {
  for_each = var.inventory.checks
  to       = checkly_api_check.availability[each.key]
  id       = each.value
}

resource "checkly_api_check" "availability" {
  for_each    = local.checks
  name        = "Gredice ${each.value.label}"
  description = "Production availability monitor for https://${each.value.host}.gredice.com/"
  tags        = ["gredice", "gredice-status", "production"]
  activated   = true
  frequency   = 30
  locations   = ["eu-central-1"]
  should_fail = try(each.value.should_fail, false)

  degraded_response_time    = 5000
  max_response_time         = 20000
  use_global_alert_settings = true
  alert_channel_subscriptions = [{
    channel_id = checkly_alert_channel.email.id
    activated  = true
  }]

  request = {
    method           = "GET"
    url              = "https://${each.value.host}.gredice.com/${try(each.value.path, "")}"
    headers          = { "User-Agent" = "Gredice Checkly monitor" }
    follow_redirects = true
    ip_family        = "IPv4"
    body_type        = "NONE"
    skip_ssl         = false
    assertions = [{
      source     = "STATUS_CODE"
      comparison = "EQUALS"
      target     = try(each.value.expected, "200")
    }]
  }

  retry_strategy = {
    type                 = "FIXED"
    base_backoff_seconds = 0
    max_duration_seconds = 600
    max_retries          = 1
    same_region          = false
  }

  lifecycle { prevent_destroy = true }
}

import {
  to = checkly_alert_channel.email
  id = tostring(var.inventory.channel)
}

resource "checkly_alert_channel" "email" {
  email                = { address = var.inventory.email }
  auto_subscribe       = false
  send_degraded        = false
  send_failure         = true
  send_recovery        = true
  ssl_expiry           = false
  ssl_expiry_threshold = 30

  lifecycle { prevent_destroy = true }
}
