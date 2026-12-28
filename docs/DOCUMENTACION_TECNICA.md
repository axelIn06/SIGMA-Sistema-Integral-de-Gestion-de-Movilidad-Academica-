# Documentación técnica, operación, despliegue y recuperación — SIGMA OCRI

> **Versión:** 1.0.0 (Entrega final — diciembre 2026)  
> **Sistema:** SIGMA — Sistema Integral de Gestión de Movilidad Académica  
> **Institución:** Universidad Nacional de San Antonio Abad del Cusco (UNSAAC) — Oficina de Cooperación y Relaciones Internacionales (OCRI)

---

## 1. Arquitectura general

SIGMA es una aplicación web de página única (SPA) orientada a la gestión integral de la movilidad académica saliente (**SGMS**) y entrante (**SGME**):

- **Frontend:** JavaScript modular (ES Modules), Vite 8, CSS nativo con variables institucionales, `pdfjs-dist` (análisis de brochures PDF), `read-excel-file` (importación Excel), `jszip` (exportación consolidada de expedientes) y `@supabase/supabase-js`.
- **Backend administrado (Supabase):**
  - **Auth:** registro, verificación de correo institucional, inicio de sesión y recuperación de contraseña.
  - **PostgreSQL 17:** 32 migraciones versionadas en `supabase/migrations/`, disparadores de reglas de negocio, funciones RPC y políticas **Row Level Security (RLS)** optimizadas (`initplan` y políticas permisivas consolidadas).
  - **Storage:** 7 buckets privados con límites explícitos de tamaño y control de acceso por rol/titularidad.
- **Publicación web:** Vercel (`https://sigma-ocri.vercel.app`) con cabeceras HTTP de seguridad en `vercel.json` y enrutamiento SPA.
- **Proyecto Supabase remoto:** `SIGMA - OCRI South America`, región São Paulo (`sa-east-1`), referencia `nmpuumbslvsekavngjnm`.

---

## 2. Estructura del código fuente

| Ruta | Responsabilidad |
|---|---|
| `index.html` | Documento base SPA, metadatos, accesibilidad (`lang="es"`) y punto de montaje `#app`. |
| `src/app.js` | Sesión, enrutamiento, vistas por rol (`ADMIN_OCRI`, `ESTUDIANTE_UNSAAC`, `GESTOR_EXTERNO`, `ESTUDIANTE_EXTERNO`), gestión de convocatorias, nominaciones, expedientes, descarga ZIP y carga diferida de módulos. |
| `src/utils.js` | Escapado HTML (`esc`), formato de fechas, mapa de estados y etiquetas, filtros compartidos y reglas de elegibilidad saliente. |
| `src/brochure-parser.js` | Extracción estructurada de requisitos, documentos, enlaces, país, ámbito, periodo y fecha de cierre desde brochures PDF. |
| `src/call-data.js` | Normalización y ordenamiento de requisitos, materiales y avisos de convocatoria. |
| `src/call-lifecycle.js` | Evaluación de vigencia por zona horaria Lima (`America/Lima`), conclusión administrativa y archivo reversible. |
| `src/historical-rows.js` | Análisis de hojas Excel y archivos CSV multi-bloque para historial de movilidad desde 2022. |
| `src/historical-view.js` | Modal OCRI/estudiante (carga diferida) para vista previa, importación sin duplicados, búsqueda y eliminación controlada. |
| `src/institutional-reports.js` | Agregación institucional por periodo, flujo, facultad y estado; generación de CSV con BOM UTF-8 (con protección contra inyección de fórmulas) y plantilla imprimible A4 para PDF. |
| `src/reports-view.js` | Modal OCRI de reportes consolidados (carga diferida) con filtros en vivo y exportación CSV/PDF. |
| `src/help-assistant.js` | Asistente contextual en español (*Ayuda SIGMA*) tolerante a tildes y sensible al flujo/estado del expediente activo. |
| `src/styles.css` | Hoja de estilos unificada, diseño responsive para escritorio y móvil, y soporte de foco/accesibilidad. |
| `vite.config.js` | Separación de bloques (`codeSplitting`) en `vendor-supabase`, `vendor-pdf`, `vendor-office`, `vendor-particles` y aplicación base. |
| `vercel.json` | Cabeceras HTTP de seguridad (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`) y reescritura SPA. |

---

## 3. Modelo de datos, migraciones y seguridad

El esquema en `supabase/migrations/` consta de **32 migraciones SQL** acumulativas:

1. **Identidad y catálogos (`20260810` – `20260828`):** perfiles, roles (`ADMIN_OCRI`, `ESTUDIANTE_UNSAAC`, `GESTOR_EXTERNO`, `ESTUDIANTE_EXTERNO`), universidades, dominios verificados, facultades/escuelas UNSAAC y endurecimiento de privilegios `EXECUTE`.
2. **Convocatorias y postulaciones SGMS (`20260818` – `20260916`):** tablas `calls`, `call_guidelines`, `call_requirements`, `call_resources`, `call_notices`, `call_notice_links`, `applications`, `application_documents`, `acceptance_letters`, `application_status_history`, `mobility_return_documents`, límites reglamentarios (1 movilidad por año, 1 por ámbito, máximo 2 totales) y documentación de retorno (mínimo 12 créditos convalidados).
3. **Movilidad entrante SGME y ciclo de convocatorias (`20260917` – `20261109`):** `incoming_nominations`, `incoming_official_documents`, flujo de carta oficial, resolución de matrícula, certificado final obligatorio para cierre y archivo reversible de convocatorias.
4. **Historial importado, endurecimiento y optimización (`20261126` – `20261227`):**
   - `20261126172734_historical_mobilities.sql` y `20261214104500_enhance_historical_mobilities.sql`: tabla `historical_mobilities`, vinculación por correo o código UNSAAC vía RLS y cómputo en límites de elegibilidad.
   - `20261208104000_harden_call_assets_bucket.sql`: privacidad y límite de 10 MB en `call-assets`.
   - `20261215104500_fix_observed_application_resubmission_rls.sql`: corrección RLS del reenvío de subsanaciones observadas (F07).
   - `20261216121500_optimize_rls_initplan_and_fk_indexes.sql`: optimización `(select auth.uid())` e índices de claves foráneas.
   - `20261227200000_consolidate_permissive_rls_policies.sql`: consolidación de políticas permisivas múltiples para eliminar alertas de rendimiento.

### Buckets de Storage (todos privados)

| Bucket | Acceso | Límite por archivo | Uso |
|---|---|---|---|
| `application-documents` | Privado | 10 MB | Requisitos cargados por estudiantes SGMS/SGME. |
| `acceptance-letters` | Privado | 10 MB | Cartas de aceptación de universidades de destino y cartas oficiales. |
| `nomination-letters` | Privado | 10 MB | Oficios de nominación emitidos por UNSAAC. |
| `incoming-official-documents` | Privado | 10 MB | Resoluciones de matrícula y certificados finales SGME. |
| `mobility-return-documents` | Privado | 10 MB | Resolución de convalidación y certificado de destino (SGMS). |
| `call-assets` | Privado | 10 MB | Portadas y recursos adjuntos de convocatorias. |
| `profile-photos` | Privado | 5 MB | Fotografías de perfil de los usuarios. |

---

## 4. Entorno local y verificación

### Requisitos previos
- Node.js 20+ y npm
- Docker Desktop (para Supabase local y Mailpit)
- Supabase CLI (`supabase`) y `psql`

### Comandos principales

```bash
npm install
supabase start              # Levanta PostgreSQL (54322), API (54321), Studio (54323) y Mailpit (54324)
npm run dev:local           # Inicia Vite en http://localhost:5173 conectado al entorno local
```

### Suite de verificación

```bash
npm test                    # 102 pruebas unitarias y de lógica en 14 archivos (tests/*.test.mjs)
npm run format:check        # Verificación de estilo con Prettier
npm run build               # Compilación de producción con code-splitting
npm run test:sgme:local     # Integración real local Auth -> Storage -> RPC -> historial
```

Pruebas transaccionales SQL locales (ejecutadas con reversión automática o limpieza):
- `tests/call-notices.local.sql`
- `tests/call-deletion.local.sql`
- `tests/call-lifecycle.local.sql`
- `tests/incoming-flow.local.sql`
- `tests/resubmission-f07.local.sql`

---

## 5. Operación, despliegue y recuperación (US-24)

### Despliegue de base de datos (Supabase Cloud)
1. Verificar enlace al proyecto correcto:
   ```bash
   npx supabase projects list
   supabase link --project-ref nmpuumbslvsekavngjnm
   ```
2. Simular antes de aplicar cambios:
   ```bash
   npx supabase db push --linked --dry-run
   ```
3. Aplicar solo tras validar el `dry-run`:
   ```bash
   npx supabase db push --linked
   ```
4. Verificar asesores de seguridad y rendimiento en Supabase Dashboard o vía MCP (`get_advisors`).

### Despliegue de frontend (Vercel)
1. Confirmar las variables de entorno de Producción en Vercel:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
2. Nunca publicar archivos `.env.local`, `.env.remote.local`, llaves `service_role` ni contraseñas.
3. Cada `push` a la rama `main` dispara la compilación automática (`npm run build`) y publica en `https://sigma-ocri.vercel.app` con las cabeceras de `vercel.json`.

### Respaldo y recuperación ante incidentes
- **Código y esquema:** versionados en Git (`main`) y reproducibles íntegramente desde las 32 migraciones de `supabase/migrations/`.
- **Respaldo lógico de base de datos:** realizar copias periódicas mediante `pg_dump` o respaldos programados del panel de Supabase antes de cambios mayores de esquema.
- **Recuperación del frontend:** redeploy inmediato a un commit anterior estable desde el historial de despliegues de Vercel o mediante `git revert` en `main`.
- **Recuperación de base de datos:** crear una migración correctiva hacia adelante (evitar editar migraciones ya aplicadas en producción) y validar primero en Supabase local con `supabase db reset` y toda la suite de pruebas.
- **Recomendación previa a operación institucional:** habilitar *Leaked Password Protection* en Supabase Auth y rotar cualquier credencial usada durante demostraciones.
