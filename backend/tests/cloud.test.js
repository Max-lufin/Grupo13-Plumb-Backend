import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27019';
const { crearR2, validarFoto, r2Disponible } = await import('../src/services/r2.js');
const { enviarAvisos } = await import('../src/services/push.js');
test('R2 rechaza tipos y tamaños fuera del límite',()=>{
  for(const d of [{tipo:'image/svg+xml',tamano:1},{tipo:'image/jpeg',tamano:3145729},{tipo:'image/png',tamano:0},{tipo:'image/webp',tamano:1.2}]) assert.throws(()=>validarFoto(d),{ status:422 });
  validarFoto({tipo:'image/jpeg',tamano:3145728});
});
test('R2 desactivado sin configuración',async()=>{
  for(const k of ['R2_ACCOUNT_ID','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY','R2_BUCKET']) delete process.env[k];
  assert.equal(Boolean(r2Disponible()),false);
  assert.throws(()=>crearR2().get('x'),{status:503});
});
test('mock S3: PUT/GET privados vencen en 5 minutos y HEAD valida tamaño real',async()=>{
  Object.assign(process.env,{R2_ACCOUNT_ID:'test',R2_ACCESS_KEY_ID:'fake',R2_SECRET_ACCESS_KEY:'fake',R2_BUCKET:'plumb-fotos'});
  const llamadas=[];
  const r=crearR2({ cliente:{send:async c=>{llamadas.push(c);return {ContentLength:12,ContentType:'image/png'};}},firmar:async(c,cmd,op)=>{llamadas.push({cmd,op});return 'https://signed.example';} });
  assert.equal(await r.put('uuid','image/png',12),'https://signed.example');
  assert.equal(llamadas[0].cmd.input.ContentLength,12);
  assert.equal(llamadas[0].op.expiresIn,300);
  assert.ok(llamadas[0].op.signableHeaders.has('content-type'));
  await r.get('uuid'); assert.equal(llamadas[1].op.expiresIn,300);
  await r.verificar({clave:'uuid',tipo:'image/png',tamano:12});
  await assert.rejects(r.verificar({clave:'uuid',tipo:'image/png',tamano:10}),{status:422});
  await r.borrar('uuid'); assert.deepEqual(llamadas.at(-1).input,{Bucket:'plumb-fotos',Key:'uuid'});
});
test('mock push: entrega, elimina vencidas y aísla fallos',async()=>{
  const borradas=[], enviadas=[];
  const resultados=await enviarAvisos([200,404,410,500].map(n=>({endpoint:String(n),suscripcion:{n}})),{title:'Aviso'}, {
    enviar:async(s,p)=>{enviadas.push(JSON.parse(p));if(s.n!==200)throw {statusCode:s.n};},borrar:async e=>borradas.push(e)
  });
  assert.equal(enviadas.length,4);assert.deepEqual(borradas,['404','410']);assert.equal(resultados.filter(r=>r.status==='fulfilled').length,3);
});

test('fotos de solicitud: solo dueño/asignado/admin leen y solo dueño sube',async()=>{
  process.env.PG_DATABASE_URL='postgres://test:test@localhost/test';
  const { default:pg }=await import('pg');
  const original=pg.Pool.prototype.query;
  pg.Pool.prototype.query=async()=>({rows:[{id_solicitud:1,rut_cliente:'cliente',rut_maestro:'maestro'}]});
  try {
    const { listar, preparar }=await import('../src/controllers/fotos.controller.js');
    const req={params:{id:'1'},usuario:{rut:'ajeno',roles:['cliente']},body:{tipo:'image/png',tamano:12}};
    await assert.rejects(listar(req,{}),{status:403});
    req.usuario={rut:'maestro',roles:['maestro']};
    await assert.rejects(preparar(req,{}),{status:403});
    for(const usuario of [{rut:'cliente',roles:['cliente']},{rut:'maestro',roles:['maestro']},{rut:'admin',roles:['administrador']}]) {
      const prev=process.env.R2_BUCKET;delete process.env.R2_BUCKET;
      let respuesta;
      await listar({...req,usuario},{json:r=>{respuesta=r;}});
      assert.deepEqual(respuesta.data,[]);process.env.R2_BUCKET=prev;
    }
  } finally {pg.Pool.prototype.query=original;}
});
