terraform {
  required_version = "~> 1.17.0"

  required_providers {
    posthog = {
      source  = "posthog/posthog"
      version = "1.1.10"
    }
  }

  backend "azurerm" {
    use_azuread_auth     = true
    storage_account_name = "gredicetfstate"
    container_name       = "tfstate"
    key                  = "gredice/posthog.tfstate"
  }
}
