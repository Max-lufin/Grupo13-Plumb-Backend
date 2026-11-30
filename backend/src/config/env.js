import { randomBytes } from 'node:crypto';

// Configuración leída del entorno. En local viene del archivo .env; en Vercel,
// de las variables definidas en el panel del proyecto.
// Las variables ya definidas en el sistema mandan sobre el archivo
// (process.loadEnvFile las pisaría).

function requerida(nombre) {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre}. Revisa .env.example.`);
  return valor;
}

const produccion = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
if (produccion) requerida('CORS_ORIGINS');
const origenes = (process.env.CORS_ORIGINS || 'http://localhost:5173').split(',').map((o) => o.trim()).filter(Boolean);
if (origenes.some((o) => new URL(o).origin !== o || !/^https?:/.test(o))) throw new Error('CORS_ORIGINS debe contener orígenes HTTP explícitos.');

// Secreto con que se firman los tokens de sesión. En producción es obligatorio;
// en desarrollo, si falta, se genera uno al arrancar (las sesiones duran hasta reiniciar).
function secretoDeSesion() {
  if (process.env.SESION_SECRETO) return process.env.SESION_SECRETO;
  if (produccion) requerida('SESION_SECRETO');
  return randomBytes(32).toString('hex');
}

export const env = {
  mongodbUri: requerida('MONGODB_URI'),
  mongodbDb: process.env.MONGODB_DB || 'plumb',
  sesionSecreto: secretoDeSesion(),
  port: Number(process.env.PORT) || 3000,
  corsOrigins: origenes,
  produccion,
};
