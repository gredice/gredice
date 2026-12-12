terraform {
  required_providers {
    azapi = { source = "azure/azapi" }
  }
}

variable "group_id" { type = string }
variable "observer_id" { type = string }
variable "action_group_id" { type = string }
variable "table_url" { type = string }
variable "partition" { type = string }
variable "heartbeat" { type = bool }

locals {
  name = "gredice-status-${var.partition}"
  # A missed interval must not resolve an outstanding outage. Service rules
  # hold the last observed outcome. The separate heartbeat tracks freshness.
  failed = var.heartbeat ? "@if(empty(body('Latest')?['value']),true,less(ticks(first(body('Latest')?['value'])?['scheduledAt']),ticks(addMinutes(utcNow(),-45))))" : "@if(empty(body('Latest')?['value']),false,equals(first(body('Latest')?['value'])?['outcome'],'down'))"
}

resource "azapi_resource" "timer" {
  type      = "Microsoft.Logic/workflows@2019-05-01"
  parent_id = var.group_id
  name      = local.name
  location  = "northeurope"
  identity {
    type         = "UserAssigned"
    identity_ids = [var.observer_id]
  }
  body = {
    properties = {
      state = "Enabled"
      definition = {
        "$schema"      = "https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#"
        contentVersion = "1.0.0.0"
        triggers = {
          EveryThreeMinutes = {
            type       = "Recurrence"
            recurrence = { frequency = "Minute", interval = 3 }
          }
        }
        actions = {
          Latest = {
            type = "Http"
            inputs = {
              method = "GET"
              uri    = "${var.table_url}()"
              queries = {
                "$filter" = "PartitionKey eq '${var.partition}'"
                "$top"    = "1"
                "$select" = "scheduledAt,outcome"
              }
              headers = {
                "Accept"       = "application/json;odata=nometadata"
                "x-ms-version" = "2024-11-04"
                "x-ms-date"    = "@formatDateTime(utcNow(),'R')"
              }
              authentication = {
                type     = "ManagedServiceIdentity"
                identity = var.observer_id
                audience = "https://storage.azure.com/"
              }
              retryPolicy = { type = "fixed", count = 1, interval = "PT10S" }
            }
          }
          Evaluate = {
            type       = "If"
            runAfter   = { Latest = ["Succeeded"] }
            expression = local.failed
            actions = {
              Incident = {
                type = "Terminate"
                inputs = {
                  runStatus = "Failed"
                  runError  = { code = var.heartbeat ? "ScheduleMissing" : "ProbeFailed", message = local.name }
                }
              }
            }
          }
        }
        outputs = {}
      }
    }
  }
}

# Stateful metric rules send fired and resolved emails once per incident.
# The window overlaps the timer period so retries do not reset an alert.
resource "azapi_resource" "alert" {
  type      = "Microsoft.Insights/metricAlerts@2018-03-01"
  parent_id = var.group_id
  name      = local.name
  location  = "global"
  body = {
    properties = {
      description         = var.heartbeat ? "No complete Gredice probe interval in 45 minutes or monitor unavailable" : "Gredice ${var.partition} check failed or monitor unavailable"
      severity            = 2
      enabled             = true
      autoMitigate        = true
      evaluationFrequency = "PT1M"
      windowSize          = "PT5M"
      scopes              = [azapi_resource.timer.id]
      criteria = {
        "odata.type" = "Microsoft.Azure.Monitor.SingleResourceMultipleMetricCriteria"
        allOf = [{
          name            = "Incident"
          criterionType   = "StaticThresholdCriterion"
          metricNamespace = "Microsoft.Logic/workflows"
          metricName      = "RunsFailed"
          timeAggregation = "Total"
          operator        = "GreaterThan"
          threshold       = 0
        }]
      }
      actions = [{ actionGroupId = var.action_group_id }]
    }
  }
}
