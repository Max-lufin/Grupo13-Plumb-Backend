import { esquemas, validar } from '../validators/esquemas.js';
import { randomUUID } from 'node:crypto';
import { sql, postgres } from '../config/postgres.js';
import { coleccion } from '../config/mongo.js';
import { r2, r2Disponible, validarFoto } from '../services/r2.js';
import { ErrorHttp, ok } from '../utils/http.js';
const error = (status, mensaje) => new ErrorHttp(status, 'FOTOS', mensaje);
export function estado(req,res) { res.json(ok({ disponible: Boolean(r2Disponible()), mensaje: r2Disponible() ? '' : 'Las fotos están desactivadas hasta configurar R2.' })); }
async function acceso(req, escritura = false) {
  if (req.params.id) {
    validar(esquemas.id, req.params.id);
    const { rows: [s] } = await sql('SELECT * FROM solicitudes WHERE id_solicitud=$1', [req.params.id]);
    if (!s) throw error(404, 'Solicitud no encontrada.');
    if (escritura ? s.rut_cliente !== req.usuario.rut : ![s.rut_cliente,s.rut_maestro].includes(req.usuario.rut) && !req.usuario.roles.includes('administrador')) throw error(403, 'No tienes permiso para ver o subir estas fotos.');
  } else {
    req.params.rut = validar(esquemas.rut, req.params.rut);
    if (escritura && (req.params.rut !== req.usuario.rut || !req.usuario.roles.includes('maestro'))) throw error(403, 'Solo el maestro puede editar su galería.');
  }
}
export async function listar(req,res) {
  await acceso(req);
  if (!r2Disponible()) return res.json(ok([]));
  const fotos = req.params.id ? (await sql('SELECT * FROM foto_solicitud WHERE id_solicitud=$1 AND confirmada', [req.params.id])).rows : ((await (await coleccion('usuarios')).findOne({ _id: req.params.rut }))?.maestro?.fotos ?? []).filter(f => f.confirmada);
  res.json(ok(await Promise.all(fotos.map(async f => ({ clave: f.clave, url: await r2.get(f.clave) })))));
}
export async function preparar(req,res) {
  await acceso(req,true);
  validarFoto(req.body);
  const foto = { clave: `fotos/${randomUUID()}`, tipo: req.body.tipo, tamano: req.body.tamano, confirmada: false };
  const url = await r2.put(foto.clave,foto.tipo,foto.tamano);
  if (req.params.id) {
    const c = await postgres().connect();
    try {
      await c.query('BEGIN');
      await c.query('SELECT id_solicitud FROM solicitudes WHERE id_solicitud=$1 FOR UPDATE', [req.params.id]);
      const { rows: [n] } = await c.query('SELECT count(*)::int AS n FROM foto_solicitud WHERE id_solicitud=$1', [req.params.id]);
      if (n.n >= 3) throw error(422,'Máximo 3 fotos por solicitud.');
      await c.query('INSERT INTO foto_solicitud(clave,id_solicitud,tipo,tamano) VALUES($1,$2,$3,$4)', [foto.clave,req.params.id,foto.tipo,foto.tamano]);
      await c.query('COMMIT');
    } catch(e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  } else {
    const u = await coleccion('usuarios');
    const r = await u.updateOne({ _id:req.params.rut, roles:'maestro', 'maestro.fotos.9': { $exists:false } }, { $push: { 'maestro.fotos':foto } });
    if (!r.matchedCount) throw error(422,'Máximo 10 fotos en el perfil.');
  }
  res.status(201).json(ok({ clave:foto.clave,url }));
}
export async function confirmar(req,res) {
  const { clave } = validar(esquemas.claveFoto, req.body);
  await acceso(req,true);
  const foto = req.params.id ? (await sql('SELECT * FROM foto_solicitud WHERE id_solicitud=$1 AND clave=$2',[req.params.id,clave])).rows[0] : (await (await coleccion('usuarios')).findOne({ _id:req.params.rut }))?.maestro?.fotos?.find(f=>f.clave===clave);
  if (!foto) throw error(404,'Foto no encontrada.');
  await r2.verificar(foto);
  if (req.params.id) await sql('UPDATE foto_solicitud SET confirmada=true WHERE clave=$1',[foto.clave]);
  else await (await coleccion('usuarios')).updateOne({ _id:req.params.rut,'maestro.fotos.clave':foto.clave },{ $set:{ 'maestro.fotos.$.confirmada':true } });
  res.json(ok({ clave:foto.clave }));
}
export async function eliminar(req,res) {
  const { clave } = validar(esquemas.claveFoto, req.body);
  await acceso(req,true);
  const quitadas = req.params.id
    ? (await sql('DELETE FROM foto_solicitud WHERE id_solicitud=$1 AND clave=$2',[req.params.id,clave])).rowCount
    : (await (await coleccion('usuarios')).updateOne({ _id:req.params.rut },{ $pull:{ 'maestro.fotos':{ clave:clave } } })).modifiedCount;
  // Solo se borra en R2 un objeto que pertenecía a este recurso; si R2 falla, el objeto queda privado y sin referencia.
  if (quitadas) await r2.borrar(clave).catch(e => console.error('R2: no se pudo borrar la foto', e.message));
  res.json(ok(null));
}
