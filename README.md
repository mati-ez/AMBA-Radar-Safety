# AMBA Radar & Safety

PWA mobile-first para organizar búsqueda laboral en el AMBA, calcular viajes en transporte público, controlar gastos fijos y variables, y tener una ficha de seguridad/emergencia lista incluso sin conexión.

## Módulos principales
- **Radar**: seguimiento de postulaciones (rápido / carrera IT), estado, alertas y cálculo de sueldo neto descontando viáticos.
- **Viajes**: planificador de recorridos con **Google Maps Platform** (Maps JS, Places y Routes API), paradas cercanas con **OpenStreetMap** (Overpass API) y accesos rápidos a Cuándo SUBO, Google Maps, Trenes en Vivo y BA Cómo Llego.
- **Gastos**: registro mensual de gastos fijos (alquiler, servicios, etc.) y variables/superficiales, con copia rápida de recurrentes.
- **Seguridad**: ficha offline del equipo (IMEI, línea, contactos de emergencia) y checklist diario.
- **Datos**: sincronización en la nube con Firebase Auth + Firestore (vault privado para dos cuentas verificadas: titular y respaldo) más backup/importación local en JSON.

## Stack
- React 19, TypeScript, Vite, Tailwind CSS v4
- `lucide-react`, `vite-plugin-pwa`
- Firebase Auth & Cloud Firestore
- `@vis.gl/react-google-maps` + OpenStreetMap Overpass API

## Configuración al clonar desde GitHub

### 1. Instalar dependencias
```bash
npm install
```

### 2. Variables de entorno (`.env.local`)
Copiá el archivo de ejemplo y completá tus valores reales (`.env.local` está ignorado por Git):
```bash
cp .env.example .env.local
```
Variables requeridas:
- `VITE_GOOGLE_MAPS_API_KEY`: clave de Google Maps Platform (restringila por HTTP referrer y habilitá Maps JavaScript API, Places API New y Routes API).
- `VITE_OWNER_EMAIL`: email verificado de la cuenta titular.
- `VITE_BACKUP_EMAIL`: email verificado de la cuenta de respaldo.

> Sin `VITE_OWNER_EMAIL` y `VITE_BACKUP_EMAIL`, la app bloquea el acceso en la nube por seguridad (*fail-closed*), pero el modo local sigue funcionando.

### 3. Configuración de Firebase
Los archivos con datos reales no se suben al repositorio. Crealos a partir de los templates:
```bash
cp firebase-applet-config.example.json firebase-applet-config.json
cp firestore.rules.example firestore.rules
```
1. Pegá la configuración web de tu proyecto en `firebase-applet-config.json`.
2. Reemplazá `owner@example.com` y `backup@example.com` en `firestore.rules` por tus dos emails verificados (deben coincidir con `.env.local`).
3. Desplegá tus reglas a tu proyecto de Firebase (por consola o con `firebase deploy --only firestore:rules`).

### 4. Desarrollo y compilación
```bash
npm run dev      # Inicia el servidor local
npm run build    # Genera la build de producción en dist/
npm run lint     # Verifica sintaxis y tipos
```

## Notas de seguridad
- Nunca subas `.env.local`, `firebase-applet-config.json` ni `firestore.rules` con datos reales a un repositorio público.
- La app usa *default-deny* en Firestore: solo las dos cuentas verificadas declaradas en tus reglas reales pueden leer o escribir en `/vaults/primary/...`.
- Restringí siempre la clave de Google Maps por dominio/referrer y cuota diaria en Google Cloud Console.
