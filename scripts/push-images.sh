#!/usr/bin/env bash
# Première publication des images (ensuite assurée par Jenkins)
source "$(dirname "$0")/common.sh"
aws ecr get-login-password | docker login --username AWS --password-stdin "$REGISTRY"
docker build -t "$REGISTRY/mobyra-api:latest" backend
docker build -t "$REGISTRY/mobyra-web:latest" frontend
docker push "$REGISTRY/mobyra-api:latest"
docker push "$REGISTRY/mobyra-web:latest"
