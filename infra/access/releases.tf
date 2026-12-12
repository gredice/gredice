locals {
  play_environments = {
    delivery          = "Google Play - delivery"
    delivery-internal = "Google Play - delivery internal"
    garden            = "Google Play - garden"
  }
}

resource "github_repository_environment" "play" {
  for_each            = local.play_environments
  repository          = "gredice"
  environment         = each.value
  can_admins_bypass   = false
  prevent_self_review = each.key == "delivery-internal"

  reviewers {
    users = [643171]
  }

  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }

  lifecycle { prevent_destroy = true }
}

import {
  for_each = local.play_environments
  to       = github_repository_environment.play[each.key]
  id       = "gredice:${each.value}"
}

resource "github_repository_environment_deployment_policy" "play" {
  for_each       = local.play_environments
  repository     = github_repository_environment.play[each.key].repository
  environment    = github_repository_environment.play[each.key].environment
  branch_pattern = "main"

  lifecycle { prevent_destroy = true }
}

import {
  for_each = local.play_environments
  to       = github_repository_environment_deployment_policy.play[each.key]
  id       = "gredice:${each.value}:${var.inventory.play_policies[each.key]}"
}

# Only the expected fingerprints are configuration. The signing keys and the
# Play version counter stay with the Android release workflow.
resource "github_actions_environment_variable" "upload_certificate" {
  for_each      = toset(["delivery", "garden"])
  repository    = github_repository_environment.play[each.key].repository
  environment   = github_repository_environment.play[each.key].environment
  variable_name = "ANDROID_UPLOAD_CERT_SHA256"
  value         = var.inventory.upload_certificates[each.key]

  lifecycle { prevent_destroy = true }
}

import {
  for_each = toset(["delivery", "garden"])
  to       = github_actions_environment_variable.upload_certificate[each.key]
  id       = "gredice:${local.play_environments[each.key]}:ANDROID_UPLOAD_CERT_SHA256"
}

resource "github_actions_variable" "storybook_mode" {
  repository    = "gredice"
  variable_name = "STORYBOOK_VERCEL_DEPLOY_MODE"
  value         = "promote"

  lifecycle { prevent_destroy = true }
}

import {
  to = github_actions_variable.storybook_mode
  id = "gredice:STORYBOOK_VERCEL_DEPLOY_MODE"
}
