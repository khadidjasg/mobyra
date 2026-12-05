# Choix techniques

## Backend monolithique modulaire
Le domaine est restreint et les ventes modifient directement le stock. Un service unique évite la communication réseau et la cohérence distribuée. Le découpage en routeurs garde les responsabilités séparées.

## FastAPI
Validation des entrées avec Pydantic et documentation OpenAPI générée automatiquement.

## MongoDB
Un téléphone et ses variantes (couleur, capacité, stock) forment un seul document. La mise à jour du stock est conditionnelle et atomique pour chaque variante.

## React
Application monopage commune à la boutique et à l'espace professionnel.

## nginx
- Sert les fichiers compilés.
- Relaie `/api` et `/uploads` vers l'API : une seule origine pour le navigateur.
- Renvoie `index.html` pour les routes gérées par React.

## Image du frontend en deux étapes
Node.js compile l'application, puis seule la sortie compilée est copiée dans une image nginx. L'image finale ne contient ni Node.js ni les dépendances de développement.

## Option `--legacy-peer-deps`
`react-scripts` 5 déclare une dépendance optionnelle à TypeScript 3 ou 4, alors que l'arbre de dépendances peut en résoudre une version plus récente. Le projet n'utilise pas TypeScript. L'option permet à `npm ci` d'installer exactement le contenu de `package-lock.json`.

## Kubernetes
- `web` : deux à cinq instances, mise à jour progressive sans instance indisponible.
- `api` : une instance, car les photos sont sur un volume attaché à un seul nœud. Sa mise à jour provoque une courte interruption.
- `mongo` : StatefulSet avec volume persistant, à la place d'une base managée, pour limiter le coût.

## Terraform en deux ensembles
- `base` : réseau, ECR, DynamoDB, S3, SNS, Lambda et Jenkins, conservés entre les séances.
- `cluster` : EKS, nœuds et alarme, détruits après chaque séance car facturés à l'heure.

L'état est stocké dans S3 avec un verrou DynamoDB.

## Réseau
Sous-réseaux publics sans NAT Gateway, pour limiter le coût.

## Versions
- EKS 1.35, version en support standard.
- Trivy 0.69.3, version non touchée par la compromission de mars 2026.

### Pourquoi EKS 1.35 et non 1.30
EKS 1.30. Cette version est sortie du support standard et passe en support étendu, facturé davantage (environ 0,60 $ par heure pour le plan de contrôle, contre 0,10 $ en support standard). Avec un budget de 50 $, ce surcoût est inutile.


Source : documentation AWS, page « Understand the Kubernetes version lifecycle on EKS » (https://docs.aws.amazon.com/eks/latest/userguide/kubernetes-versions.html)