# Instagram Unfollowers Analyzer

Aplicación web 100% estática y privada para analizar seguidores y seguidos de Instagram, detectar quién no te sigue de vuelta y comparar exportaciones a lo largo del tiempo para ver quién te ha dejado de seguir.

## Características

- **Perfil principal configurable:** preparado por defecto para `@aalvaromariin_` (`https://www.instagram.com/aalvaromariin_/`), con soporte para que cualquier persona introduzca su enlace o `@usuario`.
- **Detección de unfollowers entre análisis:** guarda el historial de cada perfil localmente en `localStorage` para detectar quién te dejó de seguir y qué seguidores nuevos tienes desde la última exportación.
- **Compatible con la exportación oficial de Meta/Instagram:** procesa archivos `.zip`, `.json` (`followers_*.json`, `following.json`) y `.html` directamente en el navegador sin enviar datos a ningún servidor.
- **Enlaces directos y exportación CSV:** acceso directo a cada perfil detectado (`https://www.instagram.com/<usuario>/`), buscador y descarga en CSV.

## Despliegue

Al ser una web estática (`index.html`, `styles.css`, `app.js`), puede publicarse directamente en **GitHub Pages**, **Vercel** o **Netlify** sin necesidad de backend.
