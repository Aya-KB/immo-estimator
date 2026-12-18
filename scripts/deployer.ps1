# CD local : construit les images, les deploie sur le cluster Kubernetes Docker Desktop
# par mise a jour progressive, et revient en arriere si le deploiement echoue.
param([Parameter(Mandatory)][string]$Version)
$ErrorActionPreference = 'Stop'
docker build -t "immo-api:$Version" .
docker build -t "immo-front:$Version" frontend
kubectl set image deployment/immo-api "api=immo-api:$Version"
kubectl set image deployment/immo-front "frontend=immo-front:$Version"
foreach ($d in 'immo-api', 'immo-front') {
  kubectl rollout status "deployment/$d" --timeout=180s
  if ($LASTEXITCODE -ne 0) { kubectl rollout undo "deployment/$d"; throw "Echec du deploiement de $d : retour arriere effectue" }
}
kubectl get pods -o wide
