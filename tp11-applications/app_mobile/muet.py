"""Serveur 'muet' : accepte les connexions TCP sur 8998 mais ne repond JAMAIS.

Sert a verifier que la couche service abandonne apres son delai (AbortController).
Usage : python muet.py   (Ctrl+C pour arreter)
"""
import socket
import threading

PORT = 8998
srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
srv.bind(("127.0.0.1", PORT))
srv.listen(16)
print(f"muet : ecoute sur {PORT}, ne repond jamais", flush=True)
clients = []
while True:
    conn, adr = srv.accept()
    clients.append(conn)                       # garde la connexion ouverte, sans repondre
    print(f"muet : connexion acceptee de {adr}", flush=True)
