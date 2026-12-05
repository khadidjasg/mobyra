#!/usr/bin/env bash
# Usage : GRAFANA_PASSWORD=... scripts/monitoring-up.sh
source "$(dirname "$0")/common.sh"
: "${GRAFANA_PASSWORD:?Définir GRAFANA_PASSWORD}"
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update
helm upgrade --install monitoring prometheus-community/kube-prometheus-stack \
  --namespace monitoring --create-namespace \
  -f monitoring/values.yaml --set-string grafana.adminPassword="$GRAFANA_PASSWORD" --wait --timeout 10m
kubectl apply -f monitoring/alerts.yaml
echo "Grafana : kubectl -n monitoring port-forward svc/monitoring-grafana 3001:80"
