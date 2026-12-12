terraform {
  required_version = "~> 1.17.0"

  required_providers {
    checkly = {
      source  = "checkly/checkly"
      version = "2.1.0"
    }
  }

  backend "azurerm" {
    use_azuread_auth     = true
    storage_account_name = "gredicetfstate"
    container_name       = "tfstate"
    key                  = "gredice/checkly.tfstate"
  }
}
