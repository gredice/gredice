terraform {
  required_version = "1.17.3"

  required_providers {
    posthog = {
      source  = "posthog/posthog"
      version = "1.1.13"
    }
  }

  backend "azurerm" {
    use_azuread_auth     = true
    storage_account_name = "gredicetfstate"
    container_name       = "tfstate"
    key                  = "gredice/posthog.tfstate"
  }
}
