variable "region" {
  type    = string
  default = "us-east-1"
}

variable "admin_cidr" {
  description = "Adresse IP autorisée sur Jenkins, au format x.x.x.x/32"
  type        = string
}

variable "key_name" {
  type    = string
  default = "vockey"
}

variable "github_hook_cidrs" {
  description = "Plages des webhooks GitHub (https://api.github.com/meta, clé hooks)"
  type        = list(string)
  default     = ["192.30.252.0/22", "185.199.108.0/22", "140.82.112.0/20", "143.55.64.0/20"]
}
