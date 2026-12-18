| Modele | Origine | CV R2 DH (moy +/- ecart) | Test R2 DH | Test MAE (DH) | Err. mediane | Fit (s) |
|---|---|---|---|---|---|---|
| Boosting monotone | TP8 (monotonie) | 0.9640 +/- 0.0073 | 0.9711 | 161 262 | 9.7 % | 3.19 |
| Histogram Gradient Boosting | TP6 H2O (GBM), TP8 (HistGradientBoosting) | 0.9603 +/- 0.0067 | 0.9693 | 166 340 | 9.9 % | 5.66 |
| SVR | TP5 Orange (SVM) | 0.9561 +/- 0.0046 | 0.9634 | 175 353 | 10.4 % | 1.57 |
| Gradient Boosting | TP5 Orange (Orange3 GBRegressor) | 0.9547 +/- 0.0066 | 0.9507 | 187 676 | 10.0 % | 0.93 |
| Lasso | TP5 FLAML (lrl1) | 0.9536 +/- 0.0057 | 0.9609 | 202 500 | 12.7 % | 0.02 |
| Regression lineaire | TP5 Orange (regression lineaire) | 0.9529 +/- 0.0056 | 0.9604 | 203 152 | 12.6 % | 0.02 |
| Extra Trees | TP5 FLAML, TP6 H2O (XRT) | 0.9448 +/- 0.0157 | 0.9439 | 209 638 | 11.7 % | 5.8 |
| Foret aleatoire | TP1, TP2, TP3, TP5 | 0.9315 +/- 0.0158 | 0.9338 | 229 090 | 13.3 % | 6.82 |
| kNN (normalise) | TP5 Orange | 0.8965 +/- 0.0064 | 0.9130 | 301 310 | 17.7 % | 0.02 |
| Arbre de decision | TP5, TP8 | 0.8609 +/- 0.0165 | 0.8705 | 321 363 | 17.9 % | 0.02 |
| Reseau de neurones | TP6 H2O (Deep Learning) | 0.8069 +/- 0.0737 | 0.8653 | 269 325 | 14.0 % | 2.82 |
