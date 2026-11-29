# backend

API REST de Plumb (Express 5 + MongoDB 8). Grupo 13, ICI324 Bases de Datos y Programación Web, Universidad de Valparaíso.

## Ejecutar en local

```bash
docker compose up -d        # MongoDB 8 como replica set de un nodo (las transacciones lo necesitan)
cp .env.example .env        # MONGODB_URI, SESION_SECRETO, CORS_ORIGINS
npm install
npm run db:init             # crea colecciones, validadores e índices y carga ../nosql/datos
npm run dev                 # http://localhost:3000/api/v1
npm test                    # pruebas contra una base aparte (plumb_prueba)
```

## Estructura

| Carpeta | Responsabilidad |
|---|---|
| `src/routes/index.js` | Mapa completo de la API `/api/v1`, con el permiso de cada ruta |
| `src/controllers/` | Un archivo por recurso: lee la petición, revisa la propiedad del dato, llama al modelo y elige la respuesta |
| `src/validators/` | Forma de los datos (Zod) y RUT con módulo 11. Si no cumple: 400 |
| `src/models/` | Operaciones MongoDB y reglas de negocio. Si una regla no se cumple: 422 |
| `src/middlewares/` | Sesión (token JWT y roles), traducción de errores de MongoDB a 409, 422 y 503, y registro de peticiones |
| `src/config/` | Variables de entorno y cliente de MongoDB (transacciones y contadores) |
| `src/utils/` | Respuestas uniformes, contraseñas (scrypt) y tokens |
| `scripts/db-init.js` | Crea la base desde `../nosql/esquema.cjs` y `../nosql/datos` |
| `api/index.js` | Punto de entrada en Vercel |
| `tests/` | Pruebas con `node:test` y Supertest |

La referencia completa de la API, con un ejemplo por endpoint, está en [`../docs/api.md`](../docs/api.md).


## PostgreSQL + MongoDB
Configurar `DATABASE_URL` (alternativas: `PG_DATABASE_URL`, `PG_POSTGRES_URL`),
`MONGODB_URI`, `MONGODB_DB`, `SESION_SECRETO` y `CORS_ORIGINS`.
En Neon usar la URL pooled con `sslmode=require`. La aplicación reutiliza un pool pg de tres conexiones.
Exportar las variables en el proceso; no se cargan archivos de entorno automáticamente.
`npm run db:init` recrea datos de ejemplo en ambas bases (destructivo).
El esquema está en `sql/esquema.sql`: identidad común de roles normaliza las tablas
cliente, maestro y administrador de Etapa I; catálogo, perfiles y calificaciones siguen en MongoDB.
Usuarios, login y solicitudes se consultan en PostgreSQL; MongoDB conserva una copia para historial.
Los hashes scrypt existentes se conservan sin convertirlos ni invalidar contraseñas.
`GET /api/v1/salud` devuelve estados independientes y 503 si alguna base falla.
Clientes: POST público; GET propio/admin; PUT y DELETE de administrador.
Las escrituras entre motores no tienen transacción distribuida; un fallo entre escrituras puede requerir reconciliación.
Pruebas: PostgreSQL 17 en 54329, base plumb_prueba exclusiva; MongoDB replica set.

## Fotos R2 y avisos Web Push
Variables del backend: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET=plumb-fotos`; `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT=mailto:correo-del-administrador`.
Generar VAPID con `node scripts/generar-vapid.js`; guardar las claves solo en la configuración del servidor, nunca en Git. El frontend obtiene la clave pública por API.
Con las variables de PostgreSQL/Mongo ya exportadas, ejecutar `node scripts/cloud-init.js`: crea las tablas nuevas y actualiza validadores sin borrar datos. No usar `db:init` sobre datos existentes.
Mantener R2 privado. En el panel del bucket configurar CORS para los orígenes exactos del frontend, métodos PUT/GET/HEAD y cabecera Content-Type. Usar HTTPS (localhost sirve para desarrollo).
El cliente crea la solicitud antes de adjuntar sus fotos; una carga fallida conserva la solicitud y ofrece reintento. Las reservas pendientes cuentan para el límite; el cliente libera las fallidas. Quitar una foto elimina su referencia; los objetos huérfanos requieren limpieza operativa del bucket.
Las URLs PUT/GET duran 300 segundos; el PUT firma tipo y tamaño, y HEAD verifica ambos antes de publicar la referencia. Límites concurrentes: 3 por solicitud en PostgreSQL, 10 por maestro en MongoDB.
Los maestros eligen comuna al suscribirse; se notifica a suscriptores disponibles del oficio y comuna, además del maestro asignado. Los avisos generales no contienen dirección ni descripción privada; solo los participantes y administradores pueden leer fotos de la solicitud.
Sin R2/VAPID las funciones muestran su estado sin impedir solicitudes. No se prueban credenciales reales en los tests.
Validación aislada: `node --test tests/cloud.test.js`; build: `npm run build --prefix ../frontend`.
Referencias: [R2 URLs prefirmadas](https://developers.cloudflare.com/r2/api/s3/presigned-urls/), [CORS R2](https://developers.cloudflare.com/r2/buckets/cors/), [web-push](https://github.com/web-push-libs/web-push).
