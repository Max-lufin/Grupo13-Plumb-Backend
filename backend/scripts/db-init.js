import { sql, guardarUsuario, guardarSolicitud, cerrarPostgres } from '../src/config/postgres.js';
// Deja la base MongoDB como recién instalada: recrea las colecciones con sus
// validadores e índices y carga los datos de ejemplo de nosql/datos/.
// Uso: npm run db:init   (lee MONGODB_URI y MONGODB_DB del .env)
import { readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { hashContrasena } from '../src/utils/credenciales.js';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { BSON } from 'mongodb';

const require = createRequire(import.meta.url);
const { crearColecciones } = require('../../nosql/esquema.cjs');
const DATOS = new URL('../../nosql/datos/', import.meta.url);

function verificarDestino(forzar) {
  if (forzar) return;
  const urls = [process.env.MONGODB_URI, process.env.DATABASE_URL ?? process.env.PG_DATABASE_URL ?? process.env.PG_POSTGRES_URL];
  for (const uri of urls) {
    const destino = URL.canParse(uri) && new URL(uri);
    if (!destino || !['127.0.0.1', 'localhost'].includes(destino.hostname) || destino.searchParams.has('host') || destino.searchParams.has('hostaddr')) {
      throw new Error('db-init requiere bases locales. Usa --forzar solo para recrear deliberadamente ambas bases.');
    }
  }
}

export async function cargarDatos(db, { forzar = false } = {}) {
  verificarDestino(forzar);
  const usuarios = BSON.EJSON.parse(await readFile(new URL('usuarios.json', DATOS), 'utf8'), { relaxed: false });
  const archivo = new URL('../.credenciales-prueba.local.json', import.meta.url);
  let claves;
  let nuevas = false;
  if (process.env.CREDENCIALES_PRUEBA_JSON) claves = JSON.parse(process.env.CREDENCIALES_PRUEBA_JSON);
  else {
    try { claves = JSON.parse(await readFile(archivo, 'utf8')); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      claves = Object.fromEntries(usuarios.map((u) => [u.email, randomBytes(24).toString('base64url')]));
      nuevas = true;
    }
  }
  const hashes = new Map();
  const distintas = new Set();
  for (const u of usuarios) {
    const clave = claves[u.email];
    if (typeof clave !== 'string' || clave.length < 16 || distintas.has(clave)) throw new Error('Se requieren contraseñas distintas de al menos 16 caracteres por cuenta.');
    distintas.add(clave);
    hashes.set(u._id, await hashContrasena(clave));
  }
  if (nuevas) await writeFile(archivo, JSON.stringify(claves, null, 2), { mode: 0o600, flag: 'wx' });
  await crearColecciones(db, { borrar: true });
  const conteo = {};
  for (const nombre of ['oficios', 'usuarios', 'solicitudes', 'contadores']) {
    // Extended JSON conserva los tipos: ObjectId, fechas, enteros y decimales.
    const docs = nombre === 'usuarios' ? usuarios : BSON.EJSON.parse(await readFile(new URL(`${nombre}.json`, DATOS), 'utf8'), { relaxed: false });
    await db.collection(nombre).insertMany(docs);
    conteo[nombre] = docs.length;
  }
  await sql(await readFile(new URL('../sql/esquema.sql', import.meta.url), 'utf8'));
  await sql('TRUNCATE solicitudes, usuarios RESTART IDENTITY CASCADE');
  for (const u of usuarios) await guardarUsuario(u, hashes.get(u._id));
  for (const s of await db.collection('solicitudes').find().toArray()) await guardarSolicitud(s);
  await sql("SELECT setval(pg_get_serial_sequence('solicitudes','id_solicitud'), COALESCE(MAX(id_solicitud),1), MAX(id_solicitud) IS NOT NULL) FROM solicitudes");
  return conteo;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { mongo, cerrarMongo } = await import('../src/config/mongo.js');
  const forzar = process.argv.includes('--forzar');
  verificarDestino(forzar);
  const { db } = await mongo();
  console.log('Base de datos lista:', await cargarDatos(db, { forzar }));
  await cerrarMongo();
  await cerrarPostgres();
}
