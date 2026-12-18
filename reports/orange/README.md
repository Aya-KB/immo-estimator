# Workflow Orange TP5 — ImmoAI Maroc

## Fichiers

- `comparaison_gradient_boosting.ows` : workflow Orange à ouvrir dans Orange Canvas.
- `data/prepare/immobilier_orange.tab` : table Orange prête à charger, avec `prix` défini comme cible continue.
- Le workflow relie **File → Gradient Boosting → Test and Score** et charge les données du fichier. L'évaluation est configurée en validation croisée à 5 plis.

## Exécution

Depuis la racine du projet :

```powershell
.\.venv\Scripts\python.exe src\generer_workflow_orange.py
```

Ouvre ensuite `reports\orange\comparaison_gradient_boosting.ows` dans Orange3 3.41.0. Le fichier de données utilise un chemin absolu pour s'ouvrir directement dans cet environnement; relance le script si le projet est déplacé. Dans Orange, lance **Test and Score** pour lire les résultats. Le modèle du workflow est le Gradient Boosting TP5; le candidat final de production reste celui du TP8.

Toutes les lignes sont simulées. Les scores comparent des modèles sur ce jeu artificiel et ne sont pas des mesures de prix immobiliers réels.
