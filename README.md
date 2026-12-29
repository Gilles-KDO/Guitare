# Guitare

Appli de pratique de la guitare : séance du jour en blocs minutés, métronome complet, boucles YouTube et pistes MP3 au ralenti, programme souple, journal et bilan de la semaine.

Tout reste sur l'appareil. Le programme, les photos et les liens viennent d'un fichier que l'on ouvre dans l'appli, jamais de ce dépôt. Les pistes sont lues dans un dossier local, sans envoi ni modification. **Ne jamais ajouter ici de programme, de sauvegarde, de photo ou de fichier de cours.**

## Fichiers

- `js/programme.js` : dates, parcours, séance du jour, bilan (sans écran, testé)
- `js/app.js` : écrans et actions
- `js/son.js` : métronome et signaux ; `js/lecteurs.js` : MP3 et YouTube ; `js/fichiers.js` : dossier de pistes
- `js/base.js` : stockage et dessin de l'écran

Le mode essai travaille dans un espace de stockage séparé (`guitare.essai.*`) : il ne modifie jamais le vrai suivi.

Essai local : `python3 -m http.server` puis http://localhost:8000. Tests : `npm test`.

Police Barlow, licence SIL OFL (`polices/LICENCE.txt`).
