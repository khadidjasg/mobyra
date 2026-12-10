# Supervision de Mobyra

Supervision (*monitoring*) du cluster EKS `eks-mobyra` : état des pods, consommation des ressources, comportement sous charge et alertes.

## 1. Composants

| Composant | Rôle | Emplacement |
| --- | --- | --- |
| Prometheus | Collecte des métriques et évaluation des règles d'alerte | Namespace `monitoring` |
| Grafana | Tableaux de bord (*dashboards*) | Namespace `monitoring` |
| metrics-server | CPU et mémoire des pods, utilisés par le HPA | Add-on EKS |
| CloudWatch | CPU des nœuds et alarme `mobyra-node-cpu` | Service AWS |

Prometheus et Grafana sont installés avec la chart Helm `kube-prometheus-stack`.

### Stockage persistant (`monitoring/values.yaml`)

| Composant | StorageClass | Taille | Rétention |
| --- | --- | --- | --- |
| Prometheus | `gp3` | 5 Gi | 2 jours |
| Grafana | `gp3` | 2 Gi | — |

## 2. Installation et accès

```bash
GRAFANA_PASSWORD=<mot_de_passe> bash scripts/monitoring-up.sh
kubectl -n monitoring get pods,pvc

# Grafana : http://localhost:3001
kubectl -n monitoring port-forward svc/monitoring-grafana 3001:80

# Prometheus : http://localhost:9090
kubectl -n monitoring port-forward svc/monitoring-kube-prometheus-prometheus 9090:9090
```

Le mot de passe Grafana est passé en variable d'environnement et n'est pas enregistré dans Git.

## 3. Tableaux de bord

Le dashboard *Kubernetes / Compute Resources / Cluster* est exporté dans [`monitoring/dashboards/mobyra-dashboard.json`](../monitoring/dashboards/mobyra-dashboard.json). Il présente le CPU, la mémoire, le réseau et les entrées/sorties du cluster.

Le dashboard *Node Exporter / Nodes* détaille chaque nœud (CPU, charge, mémoire).

![Grafana — métriques d'un nœud](img/sup-grafana.png)

## 4. Alertes

Les règles sont définies dans `monitoring/alerts.yaml`.

| Alerte | Condition | Durée | Sévérité |
| --- | --- | --- | --- |
| `PodCrashLooping` | Un pod de `mobyra` a été en `CrashLoopBackOff` durant les 5 dernières minutes | 1 min | critical |
| `DeploymentUnavailable` | Un déploiement de `mobyra` n'a aucune instance disponible | 2 min | critical |

Aucune notification externe n'est configurée : les alertes se consultent dans Prometheus.

### Test de `PodCrashLooping`

```bash
kubectl -n mobyra create deployment crash --image=busybox:1.36 -- false
# attendre l'état Firing, puis :
kubectl -n mobyra delete deployment crash
```

![Prometheus — moteur d'alertes actif (alerte Watchdog)](img/sup-alertes.png)

*La capture montre le moteur d'alertes en fonctionnement : `Watchdog` est une alerte de contrôle, active en permanence.*

## 5. Autoscaling (HPA) sous charge

Le déploiement `web` varie de **2 à 5 réplicas**, avec une cible de **60 % de CPU**. La charge est générée par `scripts/load-test.sh`.

| Phase | CPU / cible | Réplicas |
| --- | --- | --- |
| Au repos | 2 % / 60 % | 2 |
| Pic de charge | 128 % / 60 % | 2 |
| Montée en charge (*scale up*) | 126 % puis 77 % | 4 puis 5 |
| Charge répartie | 31 à 58 % | 5 |

![HPA pendant le test de charge](img/sup-hpa.png)

## 6. Comparaison avec CloudWatch

| Critère | Prometheus / Grafana | CloudWatch |
| --- | --- | --- |
| Niveau observé | Cluster, nœuds, pods | Nœuds (métrique `CPUUtilization`) |
| Dépendance au cluster | Hébergé dans le cluster | Service managé, externe au cluster |
| Alertes | Règles PromQL | Seuil : CPU > 75 % sur 3 points en 3 minutes |
| Réaction | Affichage de l'alerte | SNS → Lambda → DynamoDB et S3 |
| Usage dans Mobyra | Diagnostic de l'application | Déclenchement de la chaîne d'incident |

Sur la période commune aux deux captures (vers 23:00 UTC le 09/12/2026), les deux outils montrent une faible charge CPU, sous 10 %. L'alarme CloudWatch est à l'état `OK`.

![CloudWatch — CPU et alarme mobyra-node-cpu](img/sup-cloudwatch.png)

## 7. Limites

- La supervision n'existe que pendant la durée de vie du cluster.
- Le nettoyage de fin de séance supprime les volumes : l'historique des métriques n'est pas conservé.
- Les alertes Prometheus ne sont envoyées vers aucun canal externe.