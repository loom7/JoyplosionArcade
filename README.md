# Joyplosion Arcade – Web-Fassung (Hauptversion)

Dieser Zweig enthält die ausgelieferte Fassung der Spiele. Die App lädt sie beim Start und behält eine Kopie auf dem Gerät.

- Immer den ganzen Stand gemeinsam aktualisieren (`manifest.json` enthält Prüfsummen); einzeln änderbar sind nur die Vorlesesätze unter `sentences/`.
- `manifest.json` → `settings`: Zeitfaktor je Sprachfassung (`tempo`) und je Spiel (`tempoJeSpiel`), Spiele, deren Musik dem Zeitfaktor folgt (`musikFolgtTempo`), die Spielfolge (`reihenfolge`) für Tagesspiel und Spielübersicht zugleich – zum Umplanen zwei Einträge tauschen –, Punktesockel (`punkteBasis`) für ein neues Spiel auf altem Platz.
- Schriften: Lizenzen in `fonts/LICENSES.txt`.

Die frühere native App liegt im Zweig `archiv`.
