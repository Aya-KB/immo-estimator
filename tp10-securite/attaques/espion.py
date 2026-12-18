"""Attaque 1 : « homme du milieu » local. Relais TCP qui affiche ce qui passe.

  9001 -> 127.0.0.1:8101 (brouillon, HTTP en clair)
  9443 -> 127.0.0.1:8443 (API réelle, HTTPS)
Le client parle au port de l'espion ; l'espion relaie et imprime les octets.
En HTTP on lit la clé et les données ; en HTTPS on ne voit que du chiffré.
"""
import asyncio
from datetime import datetime
from pathlib import Path

JOURNAL = Path(__file__).resolve().parent.parent / "tmp" / "espion.log"
RELAIS = {9001: 8101, 9443: 8443}


def montrer(port, sens, data):
    lisible = "".join(chr(b) if 32 <= b < 127 else "." for b in data[:300])
    ligne = "%s [%s %s] %d octets : %s" % (datetime.now().strftime("%H:%M:%S"), port, sens,
                                          len(data), lisible)
    print(ligne, flush=True)
    with open(JOURNAL, "a", encoding="utf-8") as f:
        f.write(ligne + "\n")


async def tuyau(lecteur, ecrivain, port, sens):
    try:
        while data := await lecteur.read(65536):
            montrer(port, sens, data)
            ecrivain.write(data)
            await ecrivain.drain()
    except (ConnectionError, OSError):
        pass
    finally:
        ecrivain.close()


def gestionnaire(port_ecoute, port_cible):
    async def traiter(lc, ec):
        ls, es = await asyncio.open_connection("127.0.0.1", port_cible)
        await asyncio.gather(tuyau(lc, es, port_ecoute, "client->serveur"),
                             tuyau(ls, ec, port_ecoute, "serveur->client"))
    return traiter


async def main():
    JOURNAL.parent.mkdir(exist_ok=True)
    serveurs = [await asyncio.start_server(gestionnaire(a, b), "127.0.0.1", a)
                for a, b in RELAIS.items()]
    print("espion actif :", ", ".join("%d->%d" % kv for kv in RELAIS.items()), flush=True)
    await asyncio.gather(*(s.serve_forever() for s in serveurs))


if __name__ == "__main__":
    asyncio.run(main())
