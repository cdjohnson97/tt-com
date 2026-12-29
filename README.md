# TT.com

Services, petits boulots et emplois au Congo-Brazzaville. Next.js, React et PostgreSQL. Conception et plan technique : `docs/superpowers/specs/`.

## Lancer sur son ordinateur

Il faut Node 24 et pnpm.

    pnpm install
    pnpm dev

Aucune base à installer : PostgreSQL tourne dans l'application et enregistre dans `data/`. Aucun message n'est envoyé : le code s'affiche à l'écran et dans le terminal.

Des offres marquées « Exemple » remplissent les pages pendant le développement. Elles n'apparaissent jamais en ligne. Pour les masquer : `TT_EXAMPLES=0`.

Pour essayer l'administration : Profil, puis « Essayer l'administration ». Ce bouton n'existe que pendant le développement et passe la double vérification.

Pour essayer une discussion à deux, ouvrez une seconde fenêtre en navigation privée avec un autre numéro.

## Vérifier

    pnpm test
    pnpm check
    pnpm build
    pnpm test:e2e

`test:e2e` utilise la version produite par `pnpm build`.

## Application Android

`pnpm android` construit `TT.com-essai.apk` avec Capacitor (dossier `android/`). L'application ouvre le site : elle n'en contient pas de copie.

- Sans réglage, elle ouvre le site de cet ordinateur. Il faut le même Wi-Fi et `next dev -p 5180` lancé. Si l'adresse de l'ordinateur change, refaire l'APK.
- Site d'essai en ligne : `TT_APP_URL=https://tt-com-tq32.onrender.com pnpm android`.
- Avec une adresse `https`, l'APK est aussi copié dans `public/tt-com.apk` : le site le propose sur `/application` après envoi du code.
- C'est une version d'essai, signée avec la clé de développement. Le Play Store demande une version signée avec votre propre clé.
- L'animation du logo est dans l'application (`mobile/www/lancement.html`) : elle démarre sans attendre le site. Après 90 secondes sans réponse, un message s'affiche.
- Dans l'application, pas encore de notifications (il faut Firebase), et l'appareil photo ne s'ouvre que si le site est en `https`.

## Mettre en ligne

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | Adresse PostgreSQL (extensions `pg_trgm` et `btree_gist`) |
| `AUTH_SECRET` | Texte aléatoire de 32 caractères au moins |
| `ADDRESS_HEADER` | En-tête donnant l'adresse du visiteur derrière un serveur intermédiaire |
| `UPLOADS_DIR` | Dossier durable des photos |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Clés des notifications, créées une fois avec `npx web-push generate-vapid-keys`. Sans elles, pas de notifications sur téléphone |
| `ADMIN_PHONES` | Numéros des personnes qui administrent TT.com, séparés par des virgules |
| `VAPID_SUBJECT` | Adresse de contact pour les services de notification : `https://…` ou `mailto:…` |
| `CODES_PAR_JOUR` | Codes envoyés au maximum par 24 heures, 500 sans réglage. L'administration est prévenue à 80 % |
| `WHATSAPP_URL`, `WHATSAPP_TOKEN`, `WHATSAPP_TEMPLATE` | Envoi des codes par WhatsApp. Sans eux, personne ne peut s'inscrire en ligne |
| `CONTACT` | Adresse ou numéro affiché dans les règles et la page des données |
| `ANDROID_PACKAGE`, `ANDROID_CERT_SHA256` | Lien avec l'application du Play Store |
| `SITE_ESSAI` | `1` sur la version d'essai : bandeau, exemples, hors des moteurs de recherche |
| `CODES_A_L_ECRAN` | `1` avec `SITE_ESSAI` et sans WhatsApp : le code de connexion s'affiche dans la page. N'importe qui peut entrer avec le numéro d'un autre, l'administration est donc fermée. Jamais pour le public |
| `PHOTOS_EN_BASE` | `1` si l'hébergeur n'a pas de disque durable : les photos vont dans la base |

Marche à suivre complète : `docs/mise-en-ligne.md`. L'administration demande en ligne un numéro de `ADMIN_PHONES` et le code d'une application d'authentification.

`TT_LOCAL=1` lève ces obligations pour un essai local de la version finale. Ne jamais l'utiliser en ligne.

## Ancienne version

`ancienne-version-svelte/` contient le premier essai en SvelteKit. Rien n'en dépend : on peut le supprimer une fois la version Next.js acceptée.
