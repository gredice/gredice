resource "github_repository_ruleset" "main" {
  repository  = "gredice"
  name        = "PR and CI"
  target      = "branch"
  enforcement = "active"

  bypass_actors {
    actor_type  = "OrganizationAdmin"
    bypass_mode = "always"
  }

  conditions {
    ref_name {
      include = ["~DEFAULT_BRANCH"]
      exclude = []
    }
  }

  rules {
    deletion         = true
    non_fast_forward = true
    pull_request {
      allowed_merge_methods             = ["merge", "squash", "rebase"]
      dismiss_stale_reviews_on_push     = true
      required_approving_review_count   = 0
      required_review_thread_resolution = true
    }
    required_status_checks {
      strict_required_status_checks_policy = false
      required_check {
        context        = "[CI] OK"
        integration_id = 15368 # GitHub Actions
      }
    }
  }

  lifecycle { prevent_destroy = true }
}

import {
  to = github_repository_ruleset.main
  id = "gredice:${var.inventory.ruleset}"
}

resource "github_repository_webhook" "status" {
  repository = "gredice"
  active     = true
  events = [
    "deployment_status", "issues", "pull_request", "pull_request_review",
    "push", "release", "workflow_run",
  ]

  configuration {
    url          = "https://status.gredice.com/api/live/ingest/github"
    content_type = "json"
    insecure_ssl = false
  }

  lifecycle {
    prevent_destroy = true
    # GitHub masks the signing secret. Rotate it alongside the status app.
    ignore_changes = [configuration[0].secret]
  }
}

import {
  to = github_repository_webhook.status
  id = "gredice/${var.inventory.status_hook}"
}

resource "github_repository_environment" "storybook" {
  repository        = "gredice"
  environment       = "storybook-production"
  can_admins_bypass = true

  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }

  lifecycle { prevent_destroy = true }
}

import {
  to = github_repository_environment.storybook
  id = "gredice:storybook-production"
}

resource "github_repository_environment_deployment_policy" "storybook" {
  repository     = github_repository_environment.storybook.repository
  environment    = github_repository_environment.storybook.environment
  branch_pattern = "main"

  lifecycle { prevent_destroy = true }
}

import {
  to = github_repository_environment_deployment_policy.storybook
  id = "gredice:storybook-production:${var.inventory.story_policy}"
}
