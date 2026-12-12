resource "vercel_blob_store" "knowledge" {
  name   = "gredice-knowledge"
  region = "fra1"
  access = "private"

  lifecycle { prevent_destroy = true }
}

import {
  to = vercel_blob_store.knowledge
  id = "${var.inventory.team}/${var.inventory.stores["gredice-knowledge"]}"
}

resource "vercel_blob_project_connection" "knowledge" {
  blob_store_id  = vercel_blob_store.knowledge.id
  project_id     = vercel_project.app["app"].id
  environments   = ["production"]
  env_var_prefix = "KNOWLEDGE_BLOB"

  lifecycle { prevent_destroy = true }
}

import {
  to = vercel_blob_project_connection.knowledge
  id = "${var.inventory.team}/${var.inventory.stores["gredice-knowledge"]}/${var.inventory.connections["gredice-knowledge/app"]}"
}
