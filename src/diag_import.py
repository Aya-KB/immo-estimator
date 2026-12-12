import importlib
for m in ['numpy', 'pandas', 'scipy', 'sklearn', 'matplotlib', 'sqlalchemy', 'mlflow',
          'joblib', 'yaml', 'fastapi', 'pydantic_core', 'jwt', 'shap']:
    try:
        importlib.import_module(m)
        print('OK       ', m)
    except Exception as e:
        print('BLOQUE   ', m, '->', str(e)[:110])
