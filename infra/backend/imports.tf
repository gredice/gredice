import {
  to = azapi_resource.group
  id = "${local.group}?api-version=2024-03-01"
}

import {
  to = azapi_resource.storage
  id = "${local.storage}?api-version=2025-06-01"
}

import {
  to = azapi_resource.blobs
  id = "${local.storage}/blobServices/default?api-version=2025-06-01"
}

import {
  to = azapi_resource.state
  id = "${local.container}?api-version=2025-06-01"
}

import {
  to = azapi_resource.operator
  id = "${local.container}/providers/Microsoft.Authorization/roleAssignments/${var.inventory.assignment}?api-version=2022-04-01"
}
