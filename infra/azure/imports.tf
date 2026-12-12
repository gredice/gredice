import {
  to = azapi_resource.shared
  id = "${local.group}?api-version=2024-03-01"
}

import {
  to = azapi_resource.email
  id = "${local.email}?api-version=2025-09-01"
}

import {
  for_each = local.domains
  to       = azapi_resource.domain[each.key]
  id       = "${local.email}/domains/${each.key}?api-version=2025-09-01"
}

import {
  for_each = var.inventory.senders
  to       = azapi_resource.sender[each.key]
  id       = "${local.email}/domains/${each.value.domain}/senderUsernames/${each.value.name}?api-version=2025-09-01"
}

import {
  to = azapi_resource.acs
  id = "${local.group}/providers/Microsoft.Communication/communicationServices/gredice-acs?api-version=2025-09-01"
}
