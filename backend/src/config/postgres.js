import pg from 'pg';
let pool;
export function postgres() {
  const connectionString = process.env.DATABASE_URL ?? process.env.PG_DATABASE_URL ?? process.env.PG_POSTGRES_URL; // DATABASE_URL primero: la crea la integración Neon de Vercel
  if (!connectionString) throw new Error('Falta PG_DATABASE_URL.');
  return pool ??= new pg.Pool({ connectionString, max: 3, connectionTimeoutMillis: 8000, idleTimeoutMillis: 10000, allowExitOnIdle: true });
}
export const sql = (text, values = []) => postgres().query(text, values);
export async function cerrarPostgres() { await pool?.end(); pool = undefined; }
export async function guardarUsuario(u, hash) {
  const valores = [u._id, u.nombre, u.email, u.telefono ?? null, u.fecha_nacimiento, u.roles];
  if (!hash) {
    const { rowCount } = await sql(`UPDATE usuarios SET nombre=$2,email=$3,telefono=$4,fecha_nacimiento=$5,roles=$6
      WHERE rut=$1`, valores);
    if (!rowCount) throw new Error('Falta la identidad relacional.');
    return;
  }
  await sql(`INSERT INTO usuarios (rut,nombre,email,telefono,fecha_nacimiento,roles,fecha_registro,contrasena)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [...valores, u.fecha_registro, hash]);
}
export async function guardarSolicitud(s) {
  await sql(`INSERT INTO solicitudes (id_solicitud,rut_cliente,rut_maestro,descripcion,direccion,fecha_servicio,estado,fecha_solicitud)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [s.folio,s.cliente._id,s.maestro._id,s.descripcion,s.direccion,s.fecha_servicio,s.estado,s.fecha_solicitud]);
}
