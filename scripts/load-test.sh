#!/usr/bin/env bash
# Charge HTTP interne pour observer l'autoscaling (Ctrl+C pour arrêter)
set -euo pipefail
kubectl -n mobyra run load --rm -i --restart=Never --image=busybox:1.36 -- \
  sh -c 'for i in $(seq 1 40); do (while true; do wget -q -O /dev/null http://web/; done) & done; wait'
