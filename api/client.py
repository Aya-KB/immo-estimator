"""Interroge le Service Kubernetes pendant N secondes et resume les reponses."""
import collections, json, sys, time, urllib.request

URL = "http://immo-api/health"
DUREE = int(sys.argv[1]) if len(sys.argv) > 1 else 10
par_pod = collections.Counter()
fin = time.time() + DUREE
while time.time() < fin:
    versions, pods, erreurs, t0 = collections.Counter(), set(), 0, time.time()
    while time.time() - t0 < 2:
        try:
            r = json.load(urllib.request.urlopen(URL, timeout=2))
            versions["v" + r.get("version_api", "1.0")] += 1
            pods.add(r.get("hote", "?"))
            par_pod[r.get("hote", "?")] += 1
        except Exception:
            erreurs += 1
        time.sleep(0.05)
    print(time.strftime("%H:%M:%S"), dict(versions), "pods:", len(pods),
          "erreurs:", erreurs, flush=True)
print("reponses par pod :", dict(par_pod))
