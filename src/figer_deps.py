import importlib.metadata as md
noms = ['fastapi', 'uvicorn', 'scikit-learn', 'pandas', 'numpy', 'scipy', 'joblib',
        'PyJWT', 'pydantic']
lignes = [n + '==' + md.version(n) for n in noms]
open('requirements-api.txt', 'w').write('\n'.join(lignes) + '\n')
print('\n'.join(lignes))
