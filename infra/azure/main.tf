variable "inventory" {
  type = object({
    subscription = string
    status_email = string
    senders = map(object({
      domain       = string
      name         = string
      display_name = string
    }))
  })
}

provider "azapi" {
  subscription_id            = var.inventory.subscription
  skip_provider_registration = true
  disable_default_output     = true
}

locals {
  subscription = "/subscriptions/${var.inventory.subscription}"
  group        = "${local.subscription}/resourceGroups/shared-europe"
  email        = "${local.group}/providers/Microsoft.Communication/emailServices/gredice-aces"
  domains      = toset(["gredice.com", "obavijesti.gredice.com"])
}

resource "azapi_resource" "shared" {
  type      = "Microsoft.Resources/resourceGroups@2024-03-01"
  parent_id = local.subscription
  name      = "shared-europe"
  location  = "westeurope"

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "email" {
  type      = "Microsoft.Communication/emailServices@2025-09-01"
  parent_id = azapi_resource.shared.id
  name      = "gredice-aces"
  location  = "global"
  body      = { properties = { dataLocation = "Europe" } }

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "domain" {
  for_each  = local.domains
  type      = "Microsoft.Communication/emailServices/domains@2025-09-01"
  parent_id = azapi_resource.email.id
  name      = each.key
  location  = "global"
  body = {
    properties = {
      domainManagement       = "CustomerManaged"
      userEngagementTracking = "Disabled"
    }
  }

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "sender" {
  for_each  = var.inventory.senders
  type      = "Microsoft.Communication/emailServices/domains/senderUsernames@2025-09-01"
  parent_id = azapi_resource.domain[each.value.domain].id
  name      = each.value.name
  body = {
    properties = {
      # The per-sender API lowercases the built-in DoNotReply username.
      username    = each.value.name
      displayName = each.value.display_name
    }
  }

  lifecycle { prevent_destroy = true }
}

resource "azapi_resource" "acs" {
  type      = "Microsoft.Communication/communicationServices@2025-09-01"
  parent_id = azapi_resource.shared.id
  name      = "gredice-acs"
  location  = "global"
  body = {
    properties = {
      dataLocation  = "Europe"
      linkedDomains = [for domain in azapi_resource.domain : domain.id]
    }
  }

  lifecycle { prevent_destroy = true }
}
