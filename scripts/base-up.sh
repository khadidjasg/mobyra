#!/usr/bin/env bash
# Usage : ADMIN_CIDR=x.x.x.x/32 scripts/base-up.sh
source "$(dirname "$0")/common.sh"
: "${ADMIN_CIDR:?Définir ADMIN_CIDR, par exemple 105.100.1.2/32}"
tf_init base
terraform -chdir=terraform/base apply -var="admin_cidr=$ADMIN_CIDR"
