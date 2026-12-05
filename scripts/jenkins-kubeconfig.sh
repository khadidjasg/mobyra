#!/usr/bin/env bash
# Génère le fichier à importer dans Jenkins (identifiant « kubeconfig »)
source "$(dirname "$0")/common.sh"
SERVER="$(kubectl config view --minify -o jsonpath='{.clusters[0].cluster.server}')"
CA="$(kubectl -n mobyra get secret jenkins-token -o jsonpath='{.data.ca\.crt}')"
TOKEN="$(kubectl -n mobyra get secret jenkins-token -o jsonpath='{.data.token}' | base64 -d)"
umask 077
cat > jenkins.kubeconfig <<EOF
apiVersion: v1
kind: Config
clusters:
  - name: mobyra
    cluster: {server: $SERVER, certificate-authority-data: $CA}
users:
  - name: jenkins
    user: {token: $TOKEN}
contexts:
  - name: mobyra
    context: {cluster: mobyra, user: jenkins, namespace: mobyra}
current-context: mobyra
EOF
echo "Fichier créé : jenkins.kubeconfig"
