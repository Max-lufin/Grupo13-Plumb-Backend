import { mongo } from '../config/mongo.js';
import { sql } from '../config/postgres.js';
import { ok } from '../utils/http.js';
export async function estado(req, res) {
  const resultados = await Promise.allSettled([
    mongo().then(({ db }) => db.command({ ping: 1 })), sql('SELECT 1'),
  ]);
  const mongoEstado = resultados[0].status === 'fulfilled';
  const postgresEstado = resultados[1].status === 'fulfilled';
  res.set('Cache-Control', 'no-store').status(mongoEstado && postgresEstado ? 200 : 503)
    .json(ok({ mongo: { conectada: mongoEstado }, postgres: { conectada: postgresEstado }, hora: new Date().toISOString() }));
}
