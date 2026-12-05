# Ressources conservées entre les séances : réseau, registre, données, alertes, Jenkins
terraform {
  required_version = ">= 1.6"
  required_providers {
    aws     = { source = "hashicorp/aws", version = "~> 5.0" }
    archive = { source = "hashicorp/archive", version = "~> 2.0" }
  }
  backend "s3" {
    key = "mobyra/base.tfstate"
  }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = { Project = "mobyra" }
  }
}

data "aws_caller_identity" "current" {}
data "aws_iam_role" "lab_role" {
  name = "LabRole"
}
