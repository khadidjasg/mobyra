# Déploiement sur AWS Academy Learner Lab

## Prérequis
AWS CLI, Terraform, kubectl, Helm, Docker et Git Bash sous Windows. Copier les identifiants de la section « AWS Details » du Lab dans `~/.aws/credentials`. Ils changent à chaque séance.

## Mise en place (une fois)

```bash
scripts/bootstrap.sh                          # BUDGET_EMAIL=... pour l'alerte
ADMIN_CIDR=<votre-ip>/32 scripts/base-up.sh
scripts/push-images.sh
```

## Début de séance

```bash
scripts/cluster-up.sh
GRAFANA_PASSWORD=<mot-de-passe> scripts/monitoring-up.sh
scripts/jenkins-kubeconfig.sh
```

Après la création, vérifier que Jenkins est démarré.

## Configuration de Jenkins
1. Ouvrir l'adresse `jenkins_url` affichée par Terraform.
2. Mot de passe initial, sur l'instance : `sudo docker exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword`.
3. Ajouter un identifiant de type « Secret file », nommé `kubeconfig`, avec le fichier `jenkins.kubeconfig`. Le remplacer à chaque nouveau cluster.
4. Créer un job « Pipeline script from SCM » pointant vers le dépôt GitHub, puis lancer un premier build manuel.
5. Dans GitHub, ajouter le webhook `http://<jenkins_ip>:8080/github-webhook/`.

## Démonstrations

| Sujet | Commande |
|---|---|
| Autoscaling | `scripts/load-test.sh` et `kubectl -n mobyra get hpa -w` |
| Retour arrière | `kubectl -n mobyra rollout undo deployment/web` |
| Alerte Prometheus | `kubectl -n mobyra create deployment crash --image=busybox:1.36 -- false`, puis `kubectl -n mobyra delete deployment crash` |
| Chaîne serverless | `aws cloudwatch set-alarm-state --alarm-name mobyra-node-cpu --state-value ALARM --state-reason "test"` |

Exporter le tableau de bord Grafana au format JSON dans `monitoring/dashboards/`.

## Fin de séance

```bash
scripts/cleanup.sh          # détruit le cluster, arrête Jenkins
scripts/cleanup.sh --all    # fin de projet : détruit aussi la base
```

L'adresse IP fixe et le disque de Jenkins restent facturés tant que l'ensemble `base` existe.
