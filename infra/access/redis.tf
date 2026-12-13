# Daily metadata checks must never inherit the Azure federation or provider
# secrets attached to the reviewed infra-production environment.
resource "github_repository_environment" "redis" {
  repository        = "gredice"
  environment       = "infra-redis"
  can_admins_bypass = false

  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }

  lifecycle { prevent_destroy = true }
}

resource "github_repository_environment_deployment_policy" "redis" {
  repository     = github_repository_environment.redis.repository
  environment    = github_repository_environment.redis.environment
  branch_pattern = "main"

  lifecycle { prevent_destroy = true }
}

variable "enable_redis_drift" {
  description = "Keep disabled during bootstrap until the manual check passes."
  type        = bool
  default     = true
}

resource "github_actions_variable" "redis_drift" {
  repository    = "gredice"
  variable_name = "REDIS_DRIFT_ENABLED"
  value         = tostring(var.enable_redis_drift)
  depends_on    = [github_repository_environment_deployment_policy.redis]
}
