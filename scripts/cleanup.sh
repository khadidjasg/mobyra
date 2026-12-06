#!/usr/bin/env bash
# Fin de séance : détruit le cluster. Avec --all : détruit aussi les ressources de base.
source "$(dirname "$0")/common.sh"

if aws eks describe-cluster --name eks-mobyra >/dev/null 2>&1; then
  aws eks update-kubeconfig --name eks-mobyra
  # Le Load Balancer et les volumes EBS doivent disparaître avant le cluster
  helm uninstall monitoring -n monitoring --wait 2>/dev/null || true
  kubectl delete namespace mobyra monitoring --ignore-not-found --timeout=300s
  sleep 60
fi
tf_init cluster
terraform -chdir=terraform/cluster destroy

if [ "${1:-}" = "--all" ]; then
  tf_init base
  terraform -chdir=terraform/base destroy -var="admin_cidr=127.0.0.1/32"
  aws s3 rb "s3://mobyra-reports-$ACCOUNT" --force || true
else
  ID="$(aws ec2 describe-instances --filters Name=tag:Name,Values=mobyra-jenkins Name=instance-state-name,Values=running \
        --query 'Reservations[].Instances[].InstanceId' --output text)"
  [ -z "$ID" ] || aws ec2 stop-instances --instance-ids $ID >/dev/null
fi

echo "Vérification des ressources restantes"
aws eks list-clusters --output text
aws elb describe-load-balancers --query 'LoadBalancerDescriptions[].LoadBalancerName' --output text
aws ec2 describe-volumes --filters Name=status,Values=available --query 'Volumes[].VolumeId' --output text