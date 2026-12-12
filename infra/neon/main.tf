variable "inventory" {
  type = object({
    project      = string
    organization = string
    database     = string
    role         = string
  })
}

import {
  to = neon_project.storage
  id = var.inventory.project
}

# The provider includes the root branch, compute, database and owner here.
# Vercel manages short-lived preview branches separately.
resource "neon_project" "storage" {
  name                      = "storage"
  org_id                    = var.inventory.organization
  region_id                 = "aws-eu-central-1"
  pg_version                = 16
  compute_provisioner       = "k8s-neonvm"
  history_retention_seconds = 21600
  store_password            = "yes"
  default_branch_protected  = false

  autoscaling_limit_min_cu = 0.25
  autoscaling_limit_max_cu = 8
  suspend_timeout_seconds  = 0 # Neon default

  branch {
    name          = "main"
    database_name = var.inventory.database
    role_name     = var.inventory.role
  }

  primary_compute {
    autoscaling_limit_min_cu = 0.25
    autoscaling_limit_max_cu = 8
    suspend_timeout_seconds  = 0
  }

  maintenance_window {
    weekdays   = [4]
    start_time = "02:00"
    end_time   = "03:00"
  }

  quota {}

  lifecycle { prevent_destroy = true }
}
