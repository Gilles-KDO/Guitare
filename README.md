# Guitare

Appli de pratique de la guitare : séance du jour en blocs minutés, métronome complet, boucles YouTube et pistes MP3 au ralenti, programme souple, journal et bilan de la semaine.

Tout reste sur l'appareil, sauf si l'on relie le suivi partagé (voir plus bas). Le programme, les photos et les liens viennent d'un fichier que l'on ouvre dans l'appli, jamais de ce dépôt. Les pistes sont lues dans un dossier local, sans envoi ni modification. **Ne jamais ajouter ici de programme, de sauvegarde, de photo ou de fichier de cours.**

## Fichiers

- `js/programme.js` : dates, parcours, séance du jour, bilan (sans écran, testé)
- `js/app.js` : écrans et actions
- `js/son.js` : métronome et signaux ; `js/batterie.js` : styles de batterie ; `js/caler.js` : calage d'une tablature sur un MP3 ; `js/lecteurs.js` : MP3 et YouTube ; `js/fichiers.js` : dossier de pistes
- `js/tablature.js` : tablatures Guitar Pro et PDF ; `vendor/` : alphaTab (MPL-2.0, police Bravura OFL, sons GeneralUser GS), guitares enregistrées (`vendor/guitares`, tonejs-instruments, CC BY 3.0) et pdf.js (Apache-2.0), avec leurs licences. Le logo alphaTab affiché dans la partition doit rester visible.
- `js/synchro.js` : suivi partagé entre appareils ; `js/fusion.js` : réunion de deux suivis (sans réseau, testé) ; `hors-ligne.js` : ouverture sans connexion, sur téléphone
- `js/base.js` : stockage et dessin de l'écran

Couleurs des boutons : rouge pour lancer, rouge foncé pour arrêter ou mettre en pause, crème pour le choix en cours, vert pour la vitesse, bleu pour les passages. « Je joue avec » (piste, guitare du fichier, vidéo du cours, silence) est partagé entre un bloc et sa tablature. À la fin d'un bloc, rien ne se coupe : le temps en plus est compté.

Le mode essai travaille dans un espace de stockage séparé (`guitare.essai.*`) : il ne modifie jamais le vrai suivi.

Suivi partagé : facultatif, dans un dépôt privé `guitare-suivi` du même compte, avec une clé d'accès limitée à ce dépôt. La clé reste sur l'appareil. Ne sont partagés que le programme, l'état et le journal du vrai suivi, et les photos. Chaque changement est fusionné avec la dernière version commune ; le mode essai n'est jamais partagé.

Sur téléphone (`TEL` dans `js/app.js`), l'écran est allégé : ni dossier de pistes, ni tablatures.

Essai local : `python3 -m http.server` puis http://localhost:8000. Tests : `npm test`.

Police Barlow, licence SIL OFL (`polices/LICENCE.txt`).
