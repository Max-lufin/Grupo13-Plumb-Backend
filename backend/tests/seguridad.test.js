import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';

process.env.NODE_ENV = 'production';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27019';
process.env.SESION_SECRETO = 'secreto-exclusivo-de-pruebas-no-utilizar-en-produccion';
process.env.CORS_ORIGINS = 'https://plumb.example';
const { default: app } = await import('../src/app.js');
const { Usuario } = await import('../src/models/usuario.model.js');
const api = request(app);

test('cookie de producción, CORS fijo, logout y límite de login', async () => {
  const original = Usuario.iniciarSesion;
  Usuario.iniciarSesion = async () => ({ token: 'solo-cookie', expiraEn: 60, usuario: { rut: '1-9', roles: ['cliente'] } });
  try {
    const r = await api.post('/api/v1/sesiones').set('Origin', 'https://plumb.example')
      .send({ email: 'prueba@example.com', contrasena: 'Prueba-fuerte-2026' }).expect(201);
    assert.equal(r.body.data.token, undefined);
    for (const atributo of ['HttpOnly', 'Secure', 'SameSite=None']) assert.ok(r.headers['set-cookie'][0].includes(atributo));
    assert.equal(r.headers['access-control-allow-origin'], 'https://plumb.example');
    assert.equal(r.headers['access-control-allow-credentials'], 'true');
    const salida = await api.delete('/api/v1/sesiones').expect(200);
    assert.match(salida.headers['set-cookie'][0], /Expires=Thu, 01 Jan 1970/);
    await api.post('/api/v1/sesiones').set('Origin', 'https://ajeno.example').send({}).expect(403);
    for (let i = 0; i < 10; i++) await api.post('/api/v1/sesiones').send({}).expect(400);
    await api.post('/api/v1/sesiones').send({}).expect(429);
  } finally {
    Usuario.iniciarSesion = original;
  }
});
