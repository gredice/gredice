terraform {
  required_version = "~> 1.17.0"

  required_providers {
    azapi = {
      source  = "azure/azapi"
      version = "2.14.0"
    }
  }

  backend "azurerm" {
    use_azuread_auth     = true
    storage_account_name = "gredicetfstate"
    container_name       = "tfstate"
    key                  = "gredice/backend.tfstate"
  }
}
