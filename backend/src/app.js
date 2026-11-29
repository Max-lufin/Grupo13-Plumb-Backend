import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { manejarErrores, rutaNoEncontrada } from './middlewares/errores.js';
import { registrarPeticiones } from './middlewares/registro.js';
import { leerSesion } from './middlewares/sesion.js';
import rutas from './routes/index.js';

const app = express();

app.disable('x-powered-by');
app.use(helmet());
// Última barrera para respuestas de consultas y documentos de demostración.
app.use((req, res, next) => {
  const json = res.json.bind(res);
  const limpiar = (valor) => {
    if (valor instanceof Date) return valor.toISOString();
    if (Array.isArray(valor)) return valor.map(limpiar);
    if (valor && typeof valor === 'object') return Object.fromEntries(Object.entries(valor)
      .filter(([clave]) => !['contrasena', 'contrasena_hash', 'token', 'sql'].includes(clave.toLowerCase()))
      .map(([clave, dato]) => [clave, limpiar(dato)]));
    if (typeof valor === 'string') return valor.replace(/scrypt\$[^\s"'`,;}]+/g, '[credencial omitida]');
    return valor;
  };
  res.json = (cuerpo) => json(limpiar(cuerpo));
  next();
});
app.set('trust proxy', 1);
app.use(cors({ origin: env.corsOrigins, credentials: true }));
// Las cookies cross-site requieren comprobar el origen también en escrituras.
app.use((req, res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('origin') && !env.corsOrigins.includes(req.get('origin'))) {
    return res.status(403).json({ ok: false, error: { codigo: 'ORIGEN_INVALIDO', mensaje: 'Origen no permitido.' } });
  }
  next();
});
app.use(express.json({ limit: '20kb' }));
app.use(registrarPeticiones);
app.use(leerSesion);

app.get('/', (req, res) => res.redirect('/api/v1'));

app.get('/api/v1', (req, res) => {
  res.json({
    ok: true,
    data: {
      nombre: 'Plumb API',
      version: '2.0.0',
      grupo: 'Grupo 13, ICI324, Universidad de Valparaíso',
      baseDeDatos: 'PostgreSQL + MongoDB',
      autenticacion: 'Cookie de sesión httpOnly obtenida en POST /api/v1/sesiones',
      recursos: ['/salud', '/sesiones', '/regiones', '/oficios', '/catalogo', '/ranking', '/maestros',
        '/clientes', '/solicitudes', '/consultas', '/nosql'].map((ruta) => `/api/v1${ruta}`),
    },
  });
});

app.use('/api/v1', rutas);

app.use(rutaNoEncontrada);
app.use(manejarErrores);

export default app;
