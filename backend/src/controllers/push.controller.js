import { esquemas, validar } from '../validators/esquemas.js';
import { z } from 'zod';
import { sql } from '../config/postgres.js';
import { pushDisponible } from '../services/push.js';
import { ErrorHttp, ok } from '../utils/http.js';
const esquema = z.object({ endpoint:z.string().url().max(2048).refine(s => {
  if (!URL.canParse(s)) return false;
  const u = new URL(s);
  return u.protocol === 'https:' && !u.username && !u.password && (u.hostname === 'fcm.googleapis.com' || u.hostname.endsWith('.push.services.mozilla.com') || u.hostname === 'updates.push.services.mozilla.com' || u.hostname.endsWith('.notify.windows.com') || u.hostname === 'web.push.apple.com');
}), keys:z.object({ p256dh:z.string().regex(/^[A-Za-z0-9_-]+={0,2}$/).min(80).max(100), auth:z.string().regex(/^[A-Za-z0-9_-]+={0,2}$/).min(20).max(30) }), comuna:z.string().trim().min(2).max(100) });
export function estado(req,res) { res.json(ok({ disponible:Boolean(pushDisponible()), clave:pushDisponible() ? process.env.VAPID_PUBLIC_KEY : null })); }
export async function guardar(req,res) {
  if (!pushDisponible()) throw new ErrorHttp(503,'PUSH_DESACTIVADO','Los avisos no están configurados.');
  const r = esquema.safeParse(req.body);
  if (!r.success) throw new ErrorHttp(422,'PUSH_INVALIDO','Suscripción o comuna inválida.');
  r.data.comuna = r.data.comuna.toLowerCase();
  await sql('INSERT INTO push_suscripcion(endpoint,rut,suscripcion) VALUES($1,$2,$3) ON CONFLICT(endpoint) DO UPDATE SET rut=$2,suscripcion=$3',[r.data.endpoint,req.usuario.rut,r.data]);
  res.status(201).json(ok(null));
}
export async function eliminar(req,res) {
  const { endpoint } = validar(esquemas.endpointPush, req.body);
  await sql('DELETE FROM push_suscripcion WHERE rut=$1 AND endpoint=$2',[req.usuario.rut,endpoint]); res.json(ok(null)); }
