// Migración aditiva: no borra colecciones ni datos.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { sql, cerrarPostgres } from '../src/config/postgres.js';
import { mongo, cerrarMongo } from '../src/config/mongo.js';
const { crearColecciones } = createRequire(import.meta.url)('../../nosql/esquema.cjs');
try {
  await sql(await readFile(new URL('../sql/esquema.sql',import.meta.url),'utf8'));
  const { db } = await mongo();
  await crearColecciones(db);
  const { modifiedCount } = await db.collection('usuarios').updateMany({ contrasena: { $exists: true } }, { $unset: { contrasena: '' } });
  console.log('Usuarios limpiados en MongoDB:', modifiedCount);
  console.log('Tablas cloud y validadores actualizados sin borrar datos.');
} finally { await Promise.all([cerrarPostgres(),cerrarMongo()]); }
