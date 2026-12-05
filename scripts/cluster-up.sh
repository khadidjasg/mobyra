#!/usr/bin/env bash
# Crée le cluster et déploie l'application
source "$(dirname "$0")/common.sh"
[ -f backend/.env ] || { echo "backend/.env introuvable"; exit 1; }

tf_init cluster
terraform -chdir=terraform/cluster apply
aws eks update-kubeconfig --name eks-mobyra

kubectl apply -f k8s/base/namespace.yaml
kubectl -n mobyra create secret generic mobyra-secrets --from-env-file=backend/.env \
  --dry-run=client -o yaml | kubectl apply -f -
kubectl kustomize k8s/aws \
  | sed -E "s#image: (mobyra-(api|web)):latest#image: $REGISTRY/\1:latest#" \
  | kubectl apply -f -
kubectl apply -f k8s/ci/rbac.yaml

kubectl -n mobyra rollout status statefulset/mongo --timeout=300s
kubectl -n mobyra rollout status deployment/api --timeout=300s
kubectl -n mobyra rollout status deployment/web --timeout=300s
kubectl -n mobyra exec deploy/api -c api -- python seed.py
kubectl -n mobyra get service web
