import subprocess
import sys

API = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8010'


def run(*a, check=True):
    print('>', ' '.join(a), flush=True)
    subprocess.run(a, check=check)


run('docker', 'rm', '-f', 'immo-front', check=False)
run('docker', 'build', '-t', 'immo-front:dev', '--build-arg', 'VITE_API_URL=' + API, 'frontend')
run('docker', 'run', '-d', '--name', 'immo-front', '-p', '5173:8080', 'immo-front:dev')
print('Interface : http://localhost:5173  (API : ' + API + ')')
