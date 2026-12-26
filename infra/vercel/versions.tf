terraform {
  required_version = "1.17.3"

  required_providers {
    vercel = {
      source  = "vercel/vercel"
      version = "5.33.3"
    }
  }

  backend "azurerm" {
    use_azuread_auth     = true
    storage_account_name = "gredicetfstate"
    container_name       = "tfstate"
    key                  = "gredice/vercel.tfstate"
  }
}
