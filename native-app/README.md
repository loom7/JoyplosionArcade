# Shape Runner

Prozedural generierter Endless Runner für Android (Kotlin, ohne externe Bibliotheken).

## Spielprinzip
- Die Figur läuft von links nach rechts, bunte geometrische Formen kommen entgegen.
- **Tippen** = Springen, **Halten** = höherer Sprung, **2× Tippen** = Doppelsprung.
- Jede ausgewichene Form explodiert in Splitter (+1 Punkt).
- Das Tempo steigt langsam mit Spielzeit und Punkten (bis ×2,8).
- Neue Hindernisarten ab 4 / 10 / 16 / 22 Punkten: schwebend (nicht springen!), pendelnd, hüpfend, Doppelformen.
- Hügel, Sterne und Himmelsfarben werden prozedural aus Rauschen erzeugt; jede Runde hat einen neuen Seed.

## APK bauen
**GitHub Actions:** Projekt in ein GitHub-Repo pushen → Workflow „Build APK“ läuft automatisch → APK unter *Releases* (oder *Actions → Artifacts*).

**Android Studio:** Ordner öffnen → *Build → Build APK(s)*.

Mindestversion: Android 8.0 (API 26).
