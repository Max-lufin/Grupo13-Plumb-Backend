import * as webpush from 'web-push';
import { sql } from '../config/postgres.js';
import { coleccion } from '../config/mongo.js';
export const pushDisponible = () => ['VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','VAPID_SUBJECT'].every(k => process.env[k]);
export async function enviarAvisos(filas, payload, { enviar = webpush.sendNotification.bind(webpush), borrar = endpoint => sql('DELETE FROM push_suscripcion WHERE endpoint=$1',[endpoint]) } = {}) {
  return Promise.allSettled(filas.map(async f => {
    try { await enviar(f.suscripcion, JSON.stringify(payload), { TTL:3600, timeout:5000 }); }
    catch(e) { if ([404,410].includes(e.statusCode)) await borrar(f.endpoint); else throw e; }
  }));
}
export async function notificarSolicitud(s, datos) {
  if (!pushDisponible()) return;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
  const usuarios = await coleccion('usuarios');
  const asignado = await usuarios.findOne({ _id:datos.rut_maestro });
  const candidatos = await usuarios.find({ roles:'maestro', 'maestro.oficio._id':asignado.maestro.oficio._id, 'maestro.disponible':true },{ projection:{ _id:1 } }).toArray();
  const { rows } = await sql(`SELECT * FROM push_suscripcion WHERE rut=ANY($1::text[]) AND (rut=$2 OR suscripcion->>'comuna'=$3)`,[candidatos.map(u=>u._id),datos.rut_maestro,datos.comuna?.trim().toLowerCase() ?? null]);
  await enviarAvisos(rows,{ title:'Plumb · Nueva solicitud', body:'Hay un nuevo trabajo de tu oficio en tu comuna.', url:'/solicitudes?vista=maestro' });
}
