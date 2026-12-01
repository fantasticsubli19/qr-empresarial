# QR Empresarial

Panel privado para administrar empresas y códigos QR dinámicos. Frontend estático para GitHub Pages y backend en Supabase.

## Incluye
- Registro e inicio de sesión con Supabase Auth.
- Gestión de empresas (crear, editar, eliminar).
- Gestión de QR (crear, editar destino, activar/desactivar, eliminar).
- Generación y descarga PNG de QR.
- Función de redirección dinámica y registro básico de escaneos.
- Políticas RLS para aislar los datos del usuario autenticado.

## 1. Crear el proyecto Supabase
1. Crea un proyecto en https://supabase.com.
2. Abre SQL Editor y ejecuta `supabase/schema.sql`.
3. En Authentication > Providers > Email, deja habilitado Email.
4. Para un sistema privado, deshabilita el registro público después de crear tu cuenta administradora (Authentication > Settings / Signups, según la interfaz). Si mantienes el registro habilitado, cualquiera podría intentar crear una cuenta; las políticas RLS mantienen sus datos separados, pero no será un portal de invitación controlada.

## 2. Configurar y desplegar la redirección
Instala Supabase CLI y autentícate:
```bash
supabase login
supabase link --project-ref TU_PROJECT_REF
supabase functions deploy redirect --no-verify-jwt
```
La función es pública porque debe aceptar escaneos sin iniciar sesión; por eso se despliega con `--no-verify-jwt`. La función necesita el secreto `SUPABASE_SERVICE_ROLE_KEY`, disponible en el entorno de Edge Functions de Supabase. No lo pongas en archivos del frontend ni en GitHub.
La URL de la función tendrá esta forma:
`https://TU-PROYECTO.supabase.co/functions/v1/redirect`

## 3. Configurar el frontend
1. Copia `config.example.js` y nómbralo `config.js`.
2. En Supabase > Project Settings > API, copia Project URL y la anon/publishable key.
3. En `config.js`, completa `supabaseUrl`, `supabaseAnonKey` y `redirectFunctionUrl`.
4. Nunca uses la `service_role` key en `config.js`.

La anon/publishable key puede estar en el navegador: las políticas RLS son la barrera de seguridad.

## 4. Publicar en GitHub Pages
1. Crea un repositorio privado o público en GitHub.
2. Sube los archivos de esta carpeta (incluido `config.js`, si decides guardar ahí la clave pública).
3. Ve a Settings > Pages.
4. En Build and deployment selecciona Deploy from a branch, rama `main`, carpeta `/ (root)`.
5. Guarda y espera la publicación.

GitHub Pages sirve sitios estáticos incluso desde un repositorio privado, sujeto a las condiciones de tu plan. Recuerda que el frontend y la clave pública serán visibles para los visitantes del sitio. La seguridad de los datos debe depender de Auth y RLS, no de ocultar la URL.

## Uso
1. Abre la URL de GitHub Pages.
2. Crea tu usuario administrador y confirma el correo si la confirmación está habilitada.
3. Inicia sesión.
4. Registra una empresa.
5. Crea un QR para esa empresa.
6. Abre el QR y descarga el PNG.
7. Cambia el destino cuando lo necesites: el código impreso no cambia.

## Notas y siguientes mejoras
- Esta primera versión es para un administrador propietario. Para invitar empleados o separar roles se debe agregar un modelo de membresías y permisos.
- El registro de escaneos almacena fecha/hora, user-agent y referer, no IP. El user-agent y referer pueden contener datos técnicos y deben reflejarse en el aviso de privacidad.
- Añadir rate limiting, captcha/anti-abuso, exportación CSV y métricas por periodo antes de un despliegue público amplio.
- La descarga PNG usa QRCode.js desde CDN y requiere conexión a internet.
