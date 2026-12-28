# Manual de usuario — SIGMA OCRI

> **Versión:** 1.0.0  
> **Aplicación:** SIGMA — Sistema Integral de Gestión de Movilidad Académica (UNSAAC — OCRI)  
> **Dirección web de referencia:** `https://sigma-ocri.vercel.app`

---

## 1. Acceso y registro

1. Ingresa al portal de SIGMA e inicia sesión con tu correo institucional y contraseña.
2. Si eres usuario nuevo, selecciona **Crear cuenta**, ingresa tu correo institucional autorizado (por ejemplo `@unsaac.edu.pe` o dominio de universidad asociada) y una contraseña segura (mínimo 8 caracteres, incluyendo mayúscula, minúscula y número).
3. Confirma tu correo mediante el enlace de verificación recibido antes de operar el sistema.
4. En caso de olvidar tu contraseña, utiliza **Recuperar contraseña** desde la pantalla de acceso.

---

## 2. Guía para Administrador OCRI (`ADMIN_OCRI`)

### 2.1 Panel general
Al ingresar, el **Panel general** muestra:
- Seis indicadores en tiempo real: *Pendientes SGMS salientes*, *Pendientes SGME entrantes*, *Expedientes en movilidad*, *Subsanaciones pendientes*, *Esperan decisión de destino* y *Convocatorias por cerrar (14 días)*.
- Accesos directos por flujo (**SGMS · Saliente** y **SGME · Entrante**).
- Tabla de expedientes recientes y accesos rápidos a **Reportes institucionales**, **Importar historial (Excel)** y **Crear convocatoria**.

### 2.2 Gestión de convocatorias
1. Accede a **Convocatorias** y elige crear una convocatoria saliente (SGMS) o entrante (SGME).
2. Puedes llenar los datos manualmente o **importar un brochure en PDF** para precargar requisitos, documentos, enlaces, país, ámbito, periodo y fecha límite.
3. Revisa y publica la convocatoria. Cuando el periodo termine, puedes **concluir** y **archivar** la convocatoria; las convocatorias archivadas se consultan en la pestaña **Archivadas** (solo visible para OCRI) sin perder sus expedientes asociados.

### 2.3 Revisión y seguimiento de expedientes
1. En **Expedientes**, combina hasta seis filtros simultáneos: búsqueda por texto (postulante, convocatoria o ID), flujo, estado (*Todos los activos*, *Concluidos* o estado específico), periodo, carta de aceptación y facultad.
2. Haz clic en **Ver expediente** para revisar datos académicos, documentos adjuntos, mapa de etapas e historial cronológico.
3. Según el flujo y la etapa, puedes:
   - Solicitar **subsanación** indicando un comentario obligatorio.
   - Registrar **no apto / no admitido**.
   - En **SGMS:** declarar *Admitido por UNSAAC*, adjuntar oficio de nominación, validar la carta de aceptación de destino, iniciar movilidad, revisar documentos de retorno (resolución de convalidación con al menos 12 créditos y certificado de destino) y concluir el expediente.
   - En **SGME:** adjuntar la carta oficial de aceptación, adjuntar la resolución de matrícula, iniciar movilidad, cargar el certificado final de estudios y concluir el expediente.
4. Utiliza **Descargar expediente (ZIP)** para obtener un paquete comprimido con los archivos del postulante y un archivo `resumen.txt`.

### 2.4 Importación y consulta de historial (Excel/CSV)
1. Haz clic en **Importar historial (Excel)** desde el Panel general.
2. Selecciona un archivo `.xlsx` (elige la hoja correspondiente) o `.csv`, verifica el periodo/ámbito por defecto y revisa la vista previa y posibles filas omitidas.
3. Presiona **Confirmar importación**: el sistema evita duplicados automáticamente y vincula cada registro a la cuenta del estudiante por correo institucional o código UNSAAC.
4. En la pestaña **Registros guardados**, busca en tiempo real o elimina registros específicos si fuera necesario.

### 2.5 Reportes institucionales consolidados (CSV / PDF)
1. Haz clic en **Reportes institucionales** (en el Panel general) o **Exportar reporte** (en Expedientes).
2. Filtra por **Periodo**, **Flujo**, **Facultad** y decide si deseas **Incluir historial importado**.
3. Consulta los 6 indicadores consolidados y las tablas por periodo, facultad y estado.
4. Selecciona **Exportar CSV / Excel** para descargar el archivo compatible con Excel o **Imprimir / Guardar PDF** para emitir el documento institucional en formato A4.

### 2.6 Universidades y usuarios
Desde **Universidades y usuarios**, registra universidades asociadas, verifica dominios de correo permitidos y administra roles o estado de cuentas.

---

## 3. Guía para Estudiante UNSAAC (`ESTUDIANTE_UNSAAC` — SGMS)

1. Completa tu perfil desde el menú superior derecho (**Mi perfil**).
2. Ingresa a **Convocatorias**, revisa los requisitos y documentos de una oportunidad saliente vigente e inicia tu postulación.
3. Completa tus datos académicos y sube los archivos PDF/documentos obligatorios. Puedes guardar **borrador** antes de enviar.
4. Envía tu postulación desde el último paso; si deseas retirarla antes de su evaluación, usa la opción de retiro disponible mientras esté en estado *Postulado*.
5. Si OCRI solicita una **subsanación**, abre tu expediente, revisa el comentario, corrige o reemplaza el documento observado y vuelve a enviar.
6. Una vez aceptado por la universidad de destino, sube tu carta de aceptación; al finalizar tu estancia, carga la resolución de convalidación (mínimo 12 créditos) y el certificado de estudios de destino.
7. Desde **Inicio** puedes consultar tu historial de movilidades importadas (**Ver historial importado**) y abrir **¿Necesitas ayuda?** (*Ayuda SIGMA*) para resolver dudas según el estado actual de tu expediente.

---

## 4. Guía para Gestor Externo (`GESTOR_EXTERNO` — SGME)

1. En **Resumen**, visualiza los indicadores de tu universidad asociada (nominaciones registradas, pendientes del estudiante, por validar y resultados).
2. En **Nominaciones y estudiantes**, pulsa **+ Nueva nominación**, selecciona una convocatoria entrante vigente e ingresa los datos y correo institucional del estudiante de tu universidad.
3. Consulta el avance y los documentos oficiales emitidos por la OCRI-UNSAAC desde **Expedientes de mi universidad** y **Resultados**.

---

## 5. Guía para Estudiante Externo (`ESTUDIANTE_EXTERNO` — SGME)

1. Tu proceso inicia cuando el gestor de tu universidad de origen registra tu nominación con tu correo institucional.
2. Ingresa o regístrate con ese mismo correo verificado: tu expediente aparecerá vinculado automáticamente en **Inicio** y **Mis postulaciones**.
3. Selecciona la facultad y escuela profesional de destino en la UNSAAC, sube los documentos obligatorios solicitados por la convocatoria y envía tu postulación.
4. Da seguimiento al mapa de estados, responde eventuales solicitudes de subsanación y descarga tus documentos oficiales (carta de aceptación, resolución de matrícula y certificado de estudios final) a medida que la OCRI los emita.
5. Si tienes dudas sobre el proceso o documentos pendientes, abre el asistente **¿Necesitas ayuda?** en la esquina inferior derecha.
