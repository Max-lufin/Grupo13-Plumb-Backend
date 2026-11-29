import assert from 'node:assert/strict';
import { test, after } from 'node:test';
delete process.env.DATABASE_URL; // los tests truncan tablas: nunca contra la base de la nube
process.env.PG_DATABASE_URL ||= 'postgres://plumb:plumb@127.0.0.1:54329/plumb_prueba';
process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27019';
const { sql, cerrarPostgres } = await import('../src/config/postgres.js');
const { Usuario } = await import('../src/models/usuario.model.js');
after(cerrarPostgres);
test('Postgres rechaza duplicados, FK y estados inválidos sin persistir cambios', async () => {
  const { postgres } = await import('../src/config/postgres.js');
  const c = await postgres().connect();
  try {
    await c.query('BEGIN');
    await c.query('SAVEPOINT prueba');
    await assert.rejects(c.query("INSERT INTO usuarios SELECT * FROM usuarios LIMIT 1"), { code: '23505' });
    await c.query('ROLLBACK TO SAVEPOINT prueba');
    await assert.rejects(c.query("UPDATE solicitudes SET estado=$1", ['invalido']), { code: '23514' });
    await c.query('ROLLBACK TO SAVEPOINT prueba');
    await assert.rejects(c.query("UPDATE solicitudes SET rut_cliente=$1", ['0000000-0']), { code: '23503' });
  } finally { await c.query('ROLLBACK'); c.release(); }
});
test('consulta parametrizada de identidad no admite inyección SQL', async () => {
  assert.equal(await Usuario.perfil("' OR '1'='1"), null);
  assert.ok((await sql('SELECT count(*)::int AS n FROM usuarios')).rows[0].n > 0);
});

test('middleware consulta roles vigentes e invalida cuentas eliminadas en Postgres', async () => {
  const { leerSesion } = await import('../src/middlewares/sesion.js');
  const { firmarToken } = await import('../src/utils/credenciales.js');
  const { env } = await import('../src/config/env.js');
  const u = (await sql('SELECT rut,roles FROM usuarios LIMIT 1')).rows[0];
  const req = { get: () => 'plumb_sesion=' + firmarToken({ sub: u.rut, roles: ['rol-falso'] }, env.sesionSecreto, 60) };
  let paso = false;
  await leerSesion(req, {}, () => { paso = true; });
  assert.ok(paso);
  assert.deepEqual(req.usuario.roles, u.roles);
  const eliminada = { get: () => 'plumb_sesion=' + firmarToken({ sub: '0000000-0' }, env.sesionSecreto, 60) };
  await assert.rejects(leerSesion(eliminada, {}, () => {}), { status: 401 });
});
