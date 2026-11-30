import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, configurarSesion } from '../api/cliente.js';

const Contexto = createContext(null);

export function ProveedorSesion({ children }) {
  const [sesion, setSesion] = useState(null);
  const [vencida, setVencida] = useState(false);

  const cerrar = useCallback(async () => {
    await api.cerrarSesion();
    setSesion(null);
  }, []);

  configurarSesion(() => { setSesion(null); setVencida(true); });

  const iniciar = useCallback(async (email, contrasena) => {
    const r = await api.iniciarSesion({ email, contrasena });
    setSesion({ usuario: r.data.usuario });
    setVencida(false);
    return r.data.usuario;
  }, []);

  useEffect(() => {
    // Borra credenciales persistidas por versiones anteriores.
    try { localStorage.removeItem('plumb.sesion'); } catch { /* almacenamiento deshabilitado */ }
    const controller = new AbortController();
    api.sesionActual(controller.signal).then((r) => setSesion({ usuario: r.data }))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const valor = useMemo(() => {
    const usuario = sesion?.usuario ?? null;
    const tiene = (rol) => Boolean(usuario?.roles.includes(rol));
    return {
      usuario,
      vencida,
      esCliente: tiene('cliente'),
      esMaestro: tiene('maestro'),
      esAdmin: tiene('administrador'),
      cliente: tiene('cliente') ? { rut_cliente: usuario.rut, nombre: usuario.nombre } : null,
      maestro: tiene('maestro') ? { rut_maestro: usuario.rut, nombre: usuario.nombre } : null,
      iniciar,
      cerrar,
    };
  }, [sesion, vencida, iniciar, cerrar]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export const useSesion = () => useContext(Contexto);
