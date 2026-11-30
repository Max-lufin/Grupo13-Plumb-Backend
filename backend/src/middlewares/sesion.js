import { Usuario } from '../models/usuario.model.js';
import { env } from '../config/env.js';
import { verificarToken } from '../utils/credenciales.js';
import { ErrorHttp } from '../utils/http.js';

// Lee la cookie httpOnly. Sin cookie, la petición
// sigue como visitante; con un token inválido o vencido, responde 401.
export async function leerSesion(req, res, next) {
  const token = (req.get('cookie') ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith('plumb_sesion='))?.slice('plumb_sesion='.length);
  if (!token) return next();
  const datos = verificarToken(token, env.sesionSecreto);
  if (!datos) throw new ErrorHttp(401, 'SESION_INVALIDA', 'Tu sesión venció o no es válida. Vuelve a iniciar sesión.');
  const usuario = await Usuario.perfil(datos.sub);
  if (!usuario) throw new ErrorHttp(401, 'SESION_INVALIDA', 'La cuenta ya no existe.');
  req.usuario = usuario;
  next();
}

// exigir() pide una sesión; exigir('administrador') además pide ese rol.
export const exigir = (...roles) => (req, res, next) => {
  if (!req.usuario) throw new ErrorHttp(401, 'SIN_SESION', 'Inicia sesión para continuar.');
  if (roles.length && !roles.some((r) => req.usuario.roles.includes(r))) {
    throw new ErrorHttp(403, 'SIN_PERMISO', 'Tu cuenta no tiene permiso para esta acción.');
  }
  next();
};

export const tieneRol = (req, rol) => Boolean(req.usuario?.roles.includes(rol));
