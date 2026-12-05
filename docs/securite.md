# Sécurité et limites connues

## Mesures en place
- Écritures et statistiques protégées par jeton JWT.
- Prix d'achat masqué aux visiteurs.
- Blocage après 5 échecs de connexion en 5 minutes pour une même adresse.
- Contrôle du type, de la taille (5 Mo) et de la signature des images.
- MongoDB accessible uniquement depuis le réseau interne de Compose.
- Port de l'API limité à la machine locale ; le trafic externe passe par nginx.
- `backend/.env` exclu du dépôt Git.
- API exécutée avec un utilisateur non privilégié.
- Aucune clé AWS dans le dépôt : les services utilisent `LabRole`.
- Jenkins limité à la mise à jour des déploiements du namespace `mobyra`.

## Limites connues
- Pas de HTTPS dans la configuration actuelle.
- MongoDB sans authentification.
- Les conteneurs `web` s'exécutent avec l'utilisateur par défaut de l'image nginx.
- `LabRole` est partagé par tous les composants AWS (contrainte du Learner Lab).
- Le scan Trivy produit un rapport sans bloquer le pipeline.
- Une seule instance de l'API et de MongoDB.
- Compteur des tentatives de connexion en mémoire, propre à chaque instance.
- Photos sur disque local par défaut, incompatible avec plusieurs instances sans stockage partagé ou S3.
- Une vente ne s'exécute pas dans une transaction : le stock est rétabli par le code en cas d'erreur.
- Les tests automatisés couvrent seulement les règles principales de l'API.
