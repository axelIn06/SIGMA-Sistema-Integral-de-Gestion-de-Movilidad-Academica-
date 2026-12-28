# SIGMA OCRI

Sistema Integral de Gestión de Movilidad Académica de la Oficina de Cooperación y Relaciones Internacionales (OCRI) de la Universidad Nacional de San Antonio Abad del Cusco (UNSAAC).

## Documentación

- [Documentación técnica, operación, despliegue y recuperación](docs/DOCUMENTACION_TECNICA.md)
- [Manual de usuario por rol](docs/MANUAL_USUARIO.md)

## Capacidades principales

- **Movilidad saliente (SGMS):** convocatorias con importación de brochures PDF, postulaciones UNSAAC, subsanaciones, nominación, carta de aceptación, documentos de retorno (≥12 créditos) y control de límites reglamentarios.
- **Movilidad entrante (SGME):** nominaciones por gestores externos, vinculación automática de expedientes, validación documental, cartas oficiales, resolución de matrícula y certificado final.
- **Seguimiento, historial y reportes:** paneles por rol, bandeja multicriterio, archivo reversible de convocatorias, importación y consulta de historial desde Excel/CSV, descarga ZIP por expediente, reportes institucionales exportables (CSV/Excel y PDF) y asistente contextual _Ayuda SIGMA_.

## Desarrollo local

```bash
npm install
supabase start
npm run dev:local
```

Variables de entorno requeridas:

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```

`npm run dev` y `npm run dev:local` usan Supabase local y Mailpit. Solo `npm run dev:remote` apunta a Supabase Cloud durante el desarrollo. En Vercel, configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` en Producción; los archivos `.env.*.local` no se publican.

## Verificación

```bash
npm test                # 102 pruebas automatizadas en 14 archivos
npm run format:check    # Validación de estilo con Prettier
npm run build           # Compilación Vite con separación de bloques
npm run test:sgme:local # Integración local Auth -> Storage -> RPC -> historial
```

## Base de datos y despliegue

El esquema cuenta con **32 migraciones SQL** en `supabase/migrations/`, sincronizadas con el proyecto remoto **SIGMA - OCRI South America** (`sa-east-1`, ref `nmpuumbslvsekavngjnm`). Web publicada: https://sigma-ocri.vercel.app.

```bash
npx supabase projects list
npx supabase db push --linked --dry-run
npx supabase db push --linked
```

Para enlazar un equipo nuevo:

```bash
supabase link --project-ref nmpuumbslvsekavngjnm
```
