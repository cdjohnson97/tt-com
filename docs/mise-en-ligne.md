# Mettre TT.com en ligne

Rien de cette page n'a encore été lancé. Les achats, les comptes et les accords sont à vous.

## 1. Avant de commencer

| À obtenir | Pourquoi |
|---|---|
| Avis d'un juriste | Loi n° 29-2019 : déclarations, droit d'héberger à l'étranger. Lui faire relire aussi `/regles` et `/confidentialite` |
| Nom de domaine | L'adresse du site. L'application Android en dépend |
| Compte WhatsApp Business vérifié | Envoyer les codes de connexion |
| Compte chez l'hébergeur | Faire tourner l'application |
| Compte développeur Google | Publier sur le Play Store |

## 2. Hébergeur

`render.yaml` décrit l'installation chez Render, en Europe : un serveur, une base PostgreSQL et un disque pour les photos. Un autre hébergeur convient s'il accepte Node 24, PostgreSQL et un disque durable.

1. Mettre le code dans un dépôt Git privé, puis créer un « Blueprint » chez Render avec ce dépôt.
2. Remplir les valeurs demandées. Leur rôle est dans le `README`.
3. Garder une copie d'`AUTH_SECRET` en lieu sûr. **S'il change**, tout le monde est déconnecté, les codes secrets et la double vérification ne marchent plus.
4. Ouvrir `/sante` : la page doit répondre « ok ».

**Le disque** simplifie le départ, avec deux limites : un seul serveur à la fois, et une courte coupure à chaque mise à jour. Un stockage d'images séparé les lèvera quand le nombre de visiteurs le demandera.

**Adresse des visiteurs :** `ADDRESS_HEADER` active la limite de codes par adresse. Vérifiez d'abord que l'en-tête choisi donne bien une adresse différente par visiteur. Sinon tout le monde partagerait la même limite. Tant qu'il est vide, les limites par numéro et par jour protègent seules.

## 3. Version d'essai

`render.essai.yaml` décrit une installation gratuite chez Render, avec sa propre base et `SITE_ESSAI=1`. Le site s'endort après 15 minutes sans visite et met environ une minute à se réveiller. La base expire au bout de 30 jours, puis Render l'efface 14 jours plus tard ([source](https://render.com/docs/free)). Y essayer chaque nouveauté avant la version publique.

## 4. Administration

1. Mettre les numéros autorisés dans `ADMIN_PHONES`.
2. **Aussitôt**, se connecter avec chacun, ouvrir Profil puis Administration, et enregistrer l'application d'authentification. Avant cela, le numéro et le code secret suffisent.
3. **Téléphone perdu :** une personne ayant accès à la base efface la clé, puis on recommence l'étape 2.

       update users set totp_secret = null, totp_step = null where phone = '+242…';

Retirer un numéro de la liste retire ses droits.

## 5. WhatsApp

1. Créer un modèle de la catégorie « Authentification », en français, avec un bouton « Copier le code ».
2. Remplir `WHATSAPP_URL` (l'adresse d'envoi des messages), `WHATSAPP_TOKEN` et `WHATSAPP_TEMPLATE` (le nom du modèle).
3. Essayer avec un numéro MTN et un numéro Airtel.

Le format suivi est celui de [Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/authentication-templates/copy-code-button-authentication-templates/). Il n'a pas encore servi avec un vrai compte.

**SMS :** aucun fournisseur n'est choisi. Le bouton SMS est donc absent en ligne. Il se branche dans `src/lib/server/sms.ts`.

## 6. Sauvegardes et alertes

- **Base :** Render permet de revenir à un moment des 3 derniers jours avec l'offre de base, 7 avec l'offre supérieure ([source](https://render.com/articles/postgres-features-that-matter-for-production-pitr-read-replicas-and-native-exten)).
- **Photos :** vérifier avant l'achat comment le disque est sauvegardé.
- **Essai obligatoire avant l'ouverture :** restaurer la base dans une copie et retrouver une offre publiée la veille.
- **Alertes :** activer celles de l'hébergeur pour les pannes. L'administration reçoit déjà un avis à 80 % du plafond de codes.

## 7. Play Store

L'application Android ouvre le site en plein écran. Il n'y a pas de second code à entretenir.

1. Avec le site en ligne, construire l'application : `TT_APP_URL=https://VOTRE-DOMAINE pnpm android`. L'APK obtenu sert aux essais.
2. Pour le Play Store, créer votre clé de signature dans Android Studio (Build, Generate Signed App Bundle, dossier `android/`) et la garder en lieu sûr : sans elle, plus de mise à jour possible. Vérifier avant le nom interne `cg.ttcom.app` : il ne change plus après publication.
3. Indiquer `/confidentialite` comme page de confidentialité et de suppression de compte.
4. **Prévoir le délai :** un compte développeur personnel récent doit d'abord faire essayer l'application par 12 personnes pendant 14 jours de suite ([Google](https://support.google.com/googleplay/android-developer/answer/14151465)).

## 8. Dernier contrôle avant d'ouvrir

- [ ] Inscription, offre, message, notification, QR code promo scanné par un commerce, sur de vrais téléphones MTN et Airtel
- [ ] Restauration de la base essayée
- [ ] Double vérification enregistrée pour chaque administrateur
- [ ] `CONTACT` rempli et textes relus par le juriste
- [ ] `TT_LOCAL` absent des réglages en ligne
