# Bilan qualitatif

> Brouillon établi à partir du code et de l'historique Git. Les sections marquées **À compléter** relèvent du vécu de l'équipe.

## Ce qui a bien fonctionné

- **Serveur autoritaire dès le départ.** Toutes les règles sont côté serveur, ce qui règle la question de la triche et rend la logique testable sans interface.
- **Travail par branches et pull requests.** Une fonctionnalité ou un correctif par branche, intégré dans `develop` par PR.
- **Tests backend.** 86 tests et environ 94 % de lignes couvertes. Les minuteurs factices et le hasard injecté gardent les tests des bombes et des bonus déterministes.
- **Tests d'intégration sur un vrai serveur.** Ils valident le protocole tel que le client le voit.

## Difficultés rencontrées

- **Bugs invisibles sur le chemin nominal.** Une trame WebSocket invalide arrêtait le serveur, et un départ du lobby faisait apparaître deux joueurs au même endroit. Les deux ont été corrigés avec un test de non-régression.
- **CI longtemps limitée au frontend.** Pendant une partie du projet, un test backend cassé ne bloquait pas le pipeline.
- **Fichiers compilés versionnés.** Des `.js` générés sont suivis par Git, au risque de différer de leurs sources TypeScript.
- **À compléter** : difficultés d'organisation, de communication entre pôles, de planning.

## Dette technique et limites connues

- `GameManager` regroupe lobby, déplacements, bombes, bonus et diffusion : il gagnerait à être découpé.
- La salle d'attente du menu fonctionne avec des données simulées et n'est pas encore reliée au serveur.
- L'écran de jeu n'affiche pas encore les bombes, les explosions ni les bonus, pourtant gérés et diffusés par le serveur.
- L'écran de jeu ne redessine pas la carte au début d'une deuxième partie.
- Le serveur ne gère qu'une seule partie à la fois.

## Pistes d'amélioration

- Plusieurs salles de jeu en parallèle.
- Types du protocole partagés entre client et serveur, pour détecter les divergences à la compilation.
- Tests de bout en bout du client.

## Retour de l'équipe

- **À compléter** : ce que chacun a appris.
- **À compléter** : ce que l'équipe ferait différemment.
