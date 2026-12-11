# Architecture

Mobyra est une application web de gestion et de vente pour une boutique de smartphones. Elle comprend trois composants (`web`, `api`, `mongo`) déployés sur Amazon EKS, entourés de services AWS pour la livraison continue, la supervision et la journalisation. Ce document décrit ce qui est déployé, les choix qui s'écartent d'une architecture de microservices classique et leurs contreparties.

## 1. Vue d'ensemble

```mermaid
flowchart LR
  U[Navigateur] -->|HTTP 80| LB[Load Balancer Classic]
  subgraph EKS["Cluster EKS eks-mobyra · namespace mobyra"]
    LB --> W["web : nginx + React (2 à 5 réplicas)"]
    W -->|/api et /uploads| A["api : FastAPI (1 instance)"]
    A --> M[("mongo : StatefulSet")]
    A -.- V1[("Volume uploads 1 Gio gp3")]
    M -.- V2[("Volume data 2 Gio gp3")]
  end
  A -->|journal des ventes| D[("DynamoDB mobyra-sales-events")]
```

Livraison, alerte et supervision :

```mermaid
flowchart LR
  G[GitHub] -->|webhook| J["Jenkins (EC2 t3.small)"]
  J -->|tests, build, scan Trivy| R[(ECR)]
  J -->|kubectl set image| EKS[Cluster EKS]
  CW["CloudWatch : alarme mobyra-node-cpu"] --> SNS[SNS mobyra-alerts]
  SNS --> L[Lambda mobyra-incident]
  L --> DI[("DynamoDB mobyra-incidents")]
  L --> S3[("S3 mobyra-reports-compte")]
  EKS -.-> P[Prometheus] --> GR[Grafana]
```

## 2. Composants

| Composant | Rôle | Déploiement sur EKS | Données persistantes |
|---|---|---|---|
| `web` | Sert l'application React compilée, relaie `/api` et `/uploads` vers l'API (une seule origine pour le navigateur) et renvoie `index.html` pour les routes gérées par React. | Deployment, 2 à 5 réplicas (autoscaling horizontal sur le CPU, cible 60 %), mise à jour progressive sans instance indisponible (`maxUnavailable: 0`, `maxSurge: 1`). Exposé par un Service de type `LoadBalancer`. | Aucune |
| `api` | API FastAPI : authentification, catalogue, ventes, statistiques, photos. Enregistre chaque événement de vente dans DynamoDB. | Deployment, 1 instance, stratégie `Recreate`, exécuté avec l'utilisateur 10001. Service interne (`ClusterIP`). | Volume `uploads` (1 Gio, gp3) pour les photos |
| `mongo` | Base de données MongoDB 7. | StatefulSet, 1 instance, exécuté avec l'utilisateur 999. Service interne sans adresse de cluster (`clusterIP: None`). | Volume `data` (2 Gio, gp3) |

Sondes de santé :

- `web` : sondes `readiness` et `liveness` sur `GET /`.
- `api` : `readiness` sur `GET /api/health` (qui vérifie aussi la base : réponse 503 si MongoDB est indisponible), `liveness` sur le port 8000.
- `mongo` : sondes TCP sur le port 27017.

Une mise à jour progressive de `web` ne retire un ancien pod que lorsque le nouveau a réussi sa sonde `readiness`.

En exécution locale (Docker Compose), seul `web` est publié (port 3000) ; l'API n'est joignable que depuis la machine et MongoDB n'est pas exposé.

## 3. Backend monolithique modulaire

Le backend est un service unique découpé en routeurs :

| Module | Responsabilité |
|---|---|
| `auth` | Connexion et jetons de session |
| `products` | Catalogue et stock |
| `sales` | Ventes, annulations, export |
| `analytics` | Indicateurs et rapports |
| `uploads` | Photos (disque local ; stockage S3 prévu dans le code, non activé dans le déploiement AWS décrit ici) |

**Pourquoi pas cinq microservices ?** Le domaine est restreint et une vente modifie directement le stock. Un service unique évite la communication réseau entre services et la cohérence distribuée. Le découpage en routeurs garde les responsabilités séparées et laisse un découpage ultérieur possible.

**Contrepartie.** Les fonctions ne peuvent pas être mises à l'échelle indépendamment, et l'API ne tourne qu'en une instance (voir section 7).

## 4. Journal des ventes dans DynamoDB

L'application n'a pas de panier : les ventes se font en caisse. Chaque vente et chaque annulation écrit un événement dans la table `mobyra-sales-events` (clé `id`). Un événement contient `id`, `event` (`sale_created` ou `sale_cancelled`), `sale_number`, `total`, `items_count` et `created_at`.

L'écriture est activée par la variable d'environnement `SALES_TABLE`, définie dans le déploiement AWS (`k8s/aws/api-env.yaml`). Elle utilise des délais courts (2 secondes de connexion, 2 secondes de lecture, 2 tentatives).

**Une panne de DynamoDB ne bloque pas la vente, par conception** : l'exception est interceptée et journalisée par l'API (message « Journalisation DynamoDB impossible »), puis la vente se poursuit. Ce comportement vient du code (`backend/app/events.py`) ; il n'a pas été éprouvé par une panne provoquée sur AWS. Contrepartie : le journal peut être incomplet si DynamoDB est indisponible au moment d'une vente.

## 5. Infrastructure AWS

### 5.1 Deux ensembles Terraform

| Ensemble | Contenu | Cycle de vie |
|---|---|---|
| `terraform/base` | VPC et sous-réseaux, ECR, tables DynamoDB, blocage de l'accès public du bucket de rapports, SNS, Lambda, instance Jenkins avec adresse IP fixe | Conservé entre les séances |
| `terraform/cluster` | Cluster EKS, groupe de nœuds, modèle de lancement, add-ons EBS CSI et metrics-server, alarme CloudWatch | Créé en début de séance, détruit en fin de séance |

Le cluster est facturé à l'heure ; le reste (réseau, registres, données, Jenkins) est conservé pour ne pas être reconstruit à chaque séance.

L'état Terraform est distant : un fichier par ensemble (`mobyra/base.tfstate`, `mobyra/cluster.tfstate`) dans le bucket S3 `mobyra-tfstate-<compte>` (versioning activé). Le verrou est une table DynamoDB `mobyra-tfstate-lock` (clé `LockID`) : deux `apply` simultanés sont impossibles. Le bucket d'état, le bucket de rapports et la table de verrou sont créés par `scripts/bootstrap.sh`, avant le premier `apply`, car l'état distant doit exister avant que Terraform ne s'en serve.

### 5.2 Réseau sans NAT Gateway

Le VPC (`mobyra-vpc`, `10.0.0.0/16`) comporte deux sous-réseaux publics (`10.0.1.0/24` en `us-east-1a`, `10.0.2.0/24` en `us-east-1b`) reliés à une passerelle Internet. Il n'y a ni NAT Gateway ni sous-réseau privé.

- **Raison** : une NAT Gateway coûte environ 35 $ par mois, hors budget du Lab (50 $).
- **Compromis** : les nœuds ont une adresse IP publique, donc une surface d'exposition plus large qu'en sous-réseaux privés. Elle est limitée par les groupes de sécurité gérés par EKS (voir `docs/securite.md`).
- **En production** : sous-réseaux privés avec NAT ou points d'accès VPC.

Le plan de contrôle EKS ne peut pas être créé en `us-east-1e` dans le Lab : les sous-réseaux utilisent donc `us-east-1a` et `us-east-1b`.

### 5.3 Cluster et nœuds

- Cluster `eks-mobyra`, version 1.35 (support standard ; voir `docs/choix-techniques.md`), rôle `LabRole`. Le point d'accès de l'API Kubernetes est public ; l'authentification est assurée par EKS.
- Groupe de nœuds `mobyra-workers` : 2 × `t3.medium` (minimum 1, maximum 3).
- Modèle de lancement : métadonnées d'instance en version 2 (jeton obligatoire) avec une limite de sauts de 2, pour que les pods accèdent aux identifiants du profil `LabRole` des nœuds (c'est ainsi que l'API écrit dans DynamoDB, sans clé stockée) ; surveillance détaillée (1 minute) activée.
- Stockage : classe `gp3` (pilote `ebs.csi.aws.com`, par défaut, `WaitForFirstConsumer`, politique de récupération `Delete`).

### 5.4 Livraison continue

Instance `mobyra-jenkins` : EC2 `t3.small`, 30 Gio gp3, adresse IP fixe, profil d'instance `LabInstanceProfile` (dans le Learner Lab, ce profil enveloppe `LabRole` : il n'y a pas de second rôle), clé `vockey`, Jenkins exécuté dans un conteneur Docker. Le webhook GitHub déclenche le pipeline (`Jenkinsfile`) :

1. **Tests** : construction de l'image de test de l'API (4 tests : écritures protégées, prix d'achat masqué, vente puis annulation qui rétablit le stock, vente supérieure au stock refusée).
2. **Build** : images `mobyra-api` et `mobyra-web`, étiquetées `<numéro de build>-<7 premiers caractères du commit>`.
3. **Scan Trivy** : rapport sur les failles `HIGH` et `CRITICAL`, sans blocage du pipeline (`--exit-code 0`).
4. **Push ECR** : publication des étiquettes de build et de `latest`.
5. **Deploy EKS** : `kubectl set image` sur `api` et `web`, puis `rollout status` (délai de 180 s chacun). En cas d'échec, le pipeline exécute `rollout undo` sur `api` et `web` et se termine en erreur.

Jenkins agit sur le cluster avec un compte de service limité aux déploiements du namespace `mobyra` (`k8s/ci/rbac.yaml`) : lecture, mise à jour des déploiements, lecture des ReplicaSets et des pods.

### 5.5 Supervision et alerte serverless

- **Prometheus et Grafana** : `kube-prometheus-stack` dans le namespace `monitoring`, volumes `gp3` (Prometheus 5 Gio avec rétention de 2 jours, Grafana 2 Gio). Règles d'alerte dans `monitoring/alerts.yaml` : `PodCrashLooping` (pod en `CrashLoopBackOff`, déclenchée après 1 minute) et `DeploymentUnavailable` (aucune instance disponible, après 2 minutes).
- **Chaîne serverless** : l'alarme CloudWatch `mobyra-node-cpu` (CPU moyen des nœuds supérieur à 75 % sur 3 périodes de 60 secondes) publie dans le topic SNS `mobyra-alerts`, qui invoque la Lambda `mobyra-incident` (Python 3.12). La fonction écrit l'incident dans la table `mobyra-incidents` et un fichier JSON dans le bucket `mobyra-reports-<compte>` (`incidents/AAAA/MM/JJ/<id>.json`).

Le test de cette chaîne utilise `aws cloudwatch set-alarm-state`, qui force l'état `ALARM` : il simule le dépassement du seuil de 75 % et ne mesure pas une charge réelle.

## 6. Noms de référence

| Élément | Nom |
|---|---|
| Région | `us-east-1` |
| Cluster EKS ; groupe de nœuds | `eks-mobyra` ; `mobyra-workers` (2 × `t3.medium`) |
| Namespaces | `mobyra`, `monitoring` |
| Dépôts ECR | `mobyra-api`, `mobyra-web` |
| Tables DynamoDB | `mobyra-sales-events`, `mobyra-incidents`, `mobyra-tfstate-lock` |
| Buckets S3 | `mobyra-tfstate-<compte>`, `mobyra-reports-<compte>` |
| SNS ; Lambda ; alarme | `mobyra-alerts` ; `mobyra-incident` ; `mobyra-node-cpu` |
| Règles Prometheus | `PodCrashLooping`, `DeploymentUnavailable` |
| Instance Jenkins | `mobyra-jenkins` (`t3.small`, profil `LabInstanceProfile`, clé `vockey`) |

## 7. Conséquences des choix et limites d'architecture

- **Une seule instance d'API.** Les photos sont sur un volume EBS attaché à un seul nœud. La stratégie `Recreate` provoque une courte interruption de l'API à chaque mise à jour. Plusieurs instances exigeraient un stockage partagé ou le stockage S3 des photos. Le compteur de tentatives de connexion, en mémoire, est aussi propre à chaque instance.
- **Une seule instance MongoDB**, sans réplication ni sauvegarde automatisée.
- **Une vente ne s'exécute pas dans une transaction** : le stock est rétabli par le code en cas d'erreur.
- **`LabRole` partagé** par le cluster, les nœuds, la Lambda et Jenkins (contrainte du Learner Lab : la création de rôles IAM est bloquée). C'est pourquoi les ressources `aws_eks_*` sont utilisées directement et non le module EKS communautaire.
