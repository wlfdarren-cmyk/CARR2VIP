# 💬 Messagerie CARR2VIP

Application de chat autonome, légère et mobile-first, pensée pour le Bénin :
interface en français, très faible consommation de données (HTML/CSS/JS sans framework), numéros de téléphone au format `+229`, et fonctionnement même en réseau instable grâce au mode démo hors ligne.

## ✨ Fonctionnalités
- Connexion simple : **nom + numéro de téléphone + rôle** (propriétaire, artisan, invité).
- **Salon général** + création de salons par bien ou par chantier (ex : « Bien Cotonou »).
- Messages **en temps réel** entre les collaborateurs (Firebase Realtime Database).
- Liste des **personnes en ligne**.
- **Mode démo hors ligne** : si Firebase n'est pas encore configuré, l'application fonctionne quand même localement (messages stockés dans le navigateur) pour tester l'interface.
- Reconnexion automatique à la dernière session.

## 📱 Accès
Ouvrez simplement : `https://wlfdarren-cmyk.github.io/CARR2VIP/chat/`

## 🔧 Activer le temps réel (Firebase, gratuit)
1. Créez un projet sur [Firebase Console](https://console.firebase.google.com).
2. Ajoutez une **Realtime Database** (mode test pour commencer).
3. Dans **Paramètres du projet > Vos applications > Web**, copiez la configuration.
4. Collez vos valeurs dans `chat/firebase-config.js` (remplacez `VOTRE_API_KEY`, etc.).
5. Déployez : dès que la configuration est valide, l'application bascule automatiquement en mode temps réel.

### Règles de sécurité recommandées (Realtime Database)
```json
{
  "rules": {
    "users": {
      ".read": true,
      "$uid": { ".write": true }
    },
    "rooms": {
      ".read": true,
      ".write": true
    },
    "messages": {
      ".read": true,
      "$room": {
        ".write": true,
        ".validate": "newData.child('text').isString() && newData.child('text').val().length <= 1000"
      }
    }
  }
}
```

> ⚠️ Ces règles conviennent à un petit groupe de confiance (5 collaborateurs). Pour un usage public, ajoutez une authentification Firebase (par téléphone) avant d'ouvrir la base.

## 🚀 Déploiement
Aucune étape supplémentaire : le dossier `chat/` est servi automatiquement par GitHub Pages avec le reste du site.

## 📝 Notes
- Aucun framework, aucune compilation : compatible avec les petits forfaits data et les connexions 2G/3G.
- Les messages sont limités à 1000 caractères et le HTML est neutralisé (protection XSS).
- Le panneau « En ligne » est masqué sur petits écrans pour gagner de la place.
