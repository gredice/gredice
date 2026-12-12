# The provider only supports native Neon installations. The installation is
# shared. Databases stay with their respective owners.
resource "vercel_marketplace_installation" "neon" {
  integration_id = var.inventory.neon_installation.integration

  lifecycle { prevent_destroy = true }
}

import {
  to = vercel_marketplace_installation.neon
  id = "${var.inventory.team}/${var.inventory.neon_installation.id}"
}
