# Supervision de Mobyra

> Document du rôle B (J7). Les passages `[À COMPLÉTER : ...]` sont à remplir avec
> les valeurs réelles relevées pendant les séances J5 et J6. Supprimer cette note
> à la fin.

## 1. Objectif

Observer l'état de l'application Mobyra sur le cluster EKS `eks-mobyra` : santé des
pods, consommation de ressources, comportement sous charge, et alerte en cas de
redémarrages en boucle d'un pod. La supervision permet de détecter un incident avant
qu'il soit remarqué par les utilisateurs et de justifier le dimensionnement choisi
(autoscaling).

## 2. Composants

| Composant | Rôle | Où |
|---|---|---|
| Prometheus | Collecte et stocke les métriques du cluster et des pods | Cluster EKS, namespace `[À COMPLÉTER]` |
| Grafana | Tableaux de bord et visualisation des métriques | Cluster EKS, namespace `[À COMPLÉTER]` |
| Alertes | Règle d'alerte `CrashLoopBackOff` | Prometheus / Grafana `[À COMPLÉTER : lequel porte la règle]` |
| metrics-server | Fournit le CPU et la mémoire des pods, nécessaire à l'autoscaling (HPA) | Add-on EKS |
| Volumes gp3 | Stockage persistant (EBS) de la supervision et de la base de données | StorageClass `gp3`, driver `aws-ebs-csi-driver` |

Le déploiement de la supervision se fait avec le script `scripts/monitoring-up.sh`,
après `scripts/cluster-up.sh`.

## 3. Accès

- **Grafana** : `[À COMPLÉTER : comment l'ouvrir, par exemple adresse du Load Balancer ou port-forward]`
  ```bash
  [À COMPLÉTER : commande d'accès, par exemple kubectl port-forward ...]
  ```
- **Prometheus** : `[À COMPLÉTER]`
- **Identifiants** : stockés hors du dépôt. Aucun mot de passe, jeton ni adresse IP
  personnelle ne figure dans ce document ni dans Git.

## 4. Tableau de bord Grafana

- **Nom du dashboard** : `[À COMPLÉTER]`
- **Fichier exporté** : `docs/grafana-dashboard.json` `[À COMPLÉTER : vérifier le chemin réel]`
- **Panneaux** :

| Panneau | Métrique | Ce qu'il montre |
|---|---|---|
| `[À COMPLÉTER]` | CPU des pods | Charge de l'application, y compris pendant le test de charge |
| `[À COMPLÉTER]` | Mémoire des pods | Consommation et risque de dépassement |
| `[À COMPLÉTER]` | Redémarrages de pods | Détection d'un `CrashLoopBackOff` |
| `[À COMPLÉTER]` | Volumes gp3 | Occupation du stockage persistant |

Capture : `B_J5_grafana.png` (dossier de preuves du compte B, hors du dépôt).

## 5. Alerte CrashLoopBackOff

- **Condition** : un pod redémarre en boucle (`[À COMPLÉTER : expression de la règle]`).
- **Seuil et durée** : `[À COMPLÉTER : par exemple plus de N redémarrages en M minutes]`.
- **Sévérité** : `[À COMPLÉTER]`.
- **Test réalisé** : un pod a été volontairement mis en échec
  (`[À COMPLÉTER : comment]`). L'alerte est passée de `Pending` à `Firing` après
  `[À COMPLÉTER : durée]`.
- **Preuve** : capture de l'alerte en `Firing` (`B_J5_alerte_firing.png`) et film de
  l'alerte.
- **Retour à la normale** : `[À COMPLÉTER : comment le pod a été corrigé et l'alerte résolue]`.

## 6. Autoscaling (HPA) sous charge

Le déploiement `web` est piloté par un HorizontalPodAutoscaler, alimenté par
metrics-server.

| Moment | Pods `web` | CPU | Observation |
|---|---|---|---|
| Avant la charge | `[À COMPLÉTER]` | `[À COMPLÉTER]` | Situation de repos |
| Pendant la charge | `[À COMPLÉTER]` | `[À COMPLÉTER]` | Montée en charge automatique |
| Après la charge | `[À COMPLÉTER]` | `[À COMPLÉTER]` | Retour au nombre initial après la stabilisation |

- **Seuil de déclenchement** : `[À COMPLÉTER : par exemple 70 % de CPU]`.
- **Minimum et maximum de pods** : `[À COMPLÉTER]`.
- Preuves : `B_J6_hpa_charge.png` et film de l'autoscaling.

## 7. Comment vérifier que la supervision fonctionne

```bash
kubectl get pods -n [À COMPLÉTER : namespace de la supervision]
kubectl get pvc -A
kubectl top pods -n mobyra
kubectl get hpa -n mobyra
```

Résultats attendus : pods de supervision en `Running`, volumes `Bound`, métriques
CPU et mémoire affichées, HPA avec une cible lisible.

## 8. Limites connues

- La supervision n'existe que tant que le cluster tourne : il est détruit à la fin de
  chaque séance (`scripts/cleanup.sh`) pour respecter le budget du Learner Lab.
- Les métriques ne sont donc pas conservées d'une séance à l'autre
  `[À COMPLÉTER : sauf si les volumes sont conservés]`.
- Le dashboard est sauvegardé en JSON pour pouvoir être réimporté à chaque nouveau
  cluster.
- L'alerte n'envoie pas de notification externe : `[À COMPLÉTER : confirmer ou corriger]`.
