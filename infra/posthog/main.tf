variable "inventory" {
  description = "Private Gredice analytics inventory. Queries and filters must never appear in Git or CI logs."
  type = object({
    organization = string
    project      = string
    settings = object({
      anonymize_ips                        = optional(bool)
      app_urls                             = optional(list(string))
      autocapture_exceptions_opt_in        = optional(bool)
      autocapture_web_vitals_opt_in        = optional(bool)
      capture_performance_opt_in           = optional(bool)
      cookieless_server_hash_mode          = optional(number)
      heatmaps_opt_in                      = optional(bool)
      recording_domains                    = optional(list(string))
      session_recording_opt_in             = optional(bool)
      surveys_opt_in                       = optional(bool)
      test_account_filters                 = optional(string)
      test_account_filters_default_checked = optional(bool)
      session_recording_network_payload_capture_config = optional(object({
        record_body    = optional(bool)
        record_headers = optional(bool)
      }))
    })
    dashboards = map(object({
      name        = string
      description = optional(string)
      pinned      = bool
      tags        = optional(set(string))
      tiles = list(object({
        insight          = string
        layouts_json     = optional(string)
        color            = optional(string)
        show_description = optional(bool)
      }))
    }))
    insights = map(object({
      name        = optional(string)
      description = optional(string)
      dashboards  = set(string)
      query_json  = string
      tags        = optional(set(string))
    }))
  })
}

provider "posthog" {
  host            = "https://eu.posthog.com"
  organization_id = var.inventory.organization
  project_id      = var.inventory.project
}

resource "posthog_project" "production" {
  name     = "Production"
  timezone = "Europe/Zagreb"

  lifecycle { prevent_destroy = true }
}

import {
  to = posthog_project.production
  id = "${var.inventory.organization}/${var.inventory.project}"
}

# Retention is intentionally read from PostHog. Changing it can remove events.
resource "posthog_project_settings" "production" {
  project_id                                       = posthog_project.production.id
  anonymize_ips                                    = var.inventory.settings.anonymize_ips
  app_urls                                         = var.inventory.settings.app_urls
  autocapture_exceptions_opt_in                    = var.inventory.settings.autocapture_exceptions_opt_in
  autocapture_web_vitals_opt_in                    = var.inventory.settings.autocapture_web_vitals_opt_in
  capture_performance_opt_in                       = var.inventory.settings.capture_performance_opt_in
  cookieless_server_hash_mode                      = var.inventory.settings.cookieless_server_hash_mode
  heatmaps_opt_in                                  = var.inventory.settings.heatmaps_opt_in
  recording_domains                                = var.inventory.settings.recording_domains
  session_recording_opt_in                         = var.inventory.settings.session_recording_opt_in
  session_recording_network_payload_capture_config = var.inventory.settings.session_recording_network_payload_capture_config
  surveys_opt_in                                   = var.inventory.settings.surveys_opt_in
  test_account_filters                             = var.inventory.settings.test_account_filters
  test_account_filters_default_checked             = var.inventory.settings.test_account_filters_default_checked

  lifecycle { prevent_destroy = true }
}

import {
  to = posthog_project_settings.production
  id = var.inventory.project
}
