# Architecture

Mobyra suit une architecture 3-tiers avec un backend monolithique modulaire.

```
Navigateur
    |
    v
web    nginx : fichiers React, relais de /api et /uploads
    |
    v
api    FastAPI
    |
    v
mongo  MongoDB
```

## Services

| Service | Rôle | Port sur la machine | Données persistantes |
|---|---|---|---|
| `web` | Interface et point d'entrée | 3000 | aucune |
| `api` | Logique métier | 8000 (local uniquement) | `backend/uploads` |
| `mongo` | Base de données | non exposé | volume `mongo_data` |

## Modules de l'API

| Module | Responsabilité |
|---|---|
| `auth` | Connexion et session |
| `products` | Catalogue et stock |
| `sales` | Ventes, annulations, export |
| `analytics` | Indicateurs et rapports |
| `uploads` | Photos, sur disque ou dans S3 |

La route `GET /api/health` indique l'état de l'API et de la base (code 503 si la base est indisponible).

## Architecture sur AWS

```
GitHub -> Jenkins (EC2) -> Trivy -> ECR -> EKS

Internet -> Load Balancer -> web -> api -> mongo
                                    |
                                    +-> DynamoDB (journal des ventes)

CloudWatch (CPU des nœuds) -> SNS -> Lambda -> DynamoDB + S3
Prometheus -> Grafana
```
