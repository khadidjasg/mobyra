# Ressources facturées à l'heure : créées en début de séance, détruites à la fin
terraform {
  required_version = ">= 1.6"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.0" }
  }
  backend "s3" {
    key = "mobyra/cluster.tfstate"
  }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = { Project = "mobyra" }
  }
}

variable "region" {
  type    = string
  default = "us-east-1"
}

variable "kubernetes_version" {
  type    = string
  default = "1.35"
}

data "aws_iam_role" "lab_role" {
  name = "LabRole"
}

data "aws_vpc" "main" {
  tags = { Name = "mobyra-vpc" }
}

data "aws_subnets" "public" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.main.id]
  }
  tags = { Tier = "public" }
}

data "aws_sns_topic" "alerts" {
  name = "mobyra-alerts"
}

resource "aws_eks_cluster" "main" {
  name     = "eks-mobyra"
  role_arn = data.aws_iam_role.lab_role.arn
  version  = var.kubernetes_version

  access_config {
    authentication_mode                         = "API_AND_CONFIG_MAP"
    bootstrap_cluster_creator_admin_permissions = true
  }

  vpc_config {
    subnet_ids             = data.aws_subnets.public.ids
    endpoint_public_access = true
  }
}

resource "aws_launch_template" "nodes" {
  name_prefix = "mobyra-node-"

  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  monitoring {
    enabled = true
  }
}

resource "aws_eks_node_group" "workers" {
  cluster_name    = aws_eks_cluster.main.name
  node_group_name = "mobyra-workers"
  node_role_arn   = data.aws_iam_role.lab_role.arn
  subnet_ids      = data.aws_subnets.public.ids
  instance_types  = ["t3.medium"]

  scaling_config {
    desired_size = 2
    max_size     = 3
    min_size     = 1
  }

  launch_template {
    id      = aws_launch_template.nodes.id
    version = aws_launch_template.nodes.latest_version
  }
}

resource "aws_eks_addon" "extra" {
  for_each     = toset(["aws-ebs-csi-driver", "metrics-server"])
  cluster_name = aws_eks_cluster.main.name
  addon_name   = each.key
  depends_on   = [aws_eks_node_group.workers]
}

resource "aws_cloudwatch_metric_alarm" "node_cpu" {
  alarm_name          = "mobyra-node-cpu"
  namespace           = "AWS/EC2"
  metric_name         = "CPUUtilization"
  statistic           = "Average"
  period              = 60
  evaluation_periods  = 3
  threshold           = 75
  comparison_operator = "GreaterThanThreshold"
  alarm_actions       = [data.aws_sns_topic.alerts.arn]
  dimensions = {
    AutoScalingGroupName = aws_eks_node_group.workers.resources[0].autoscaling_groups[0].name
  }
}
