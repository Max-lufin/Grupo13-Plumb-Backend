import CampoComuna from './CampoComuna.jsx';
import { useEffect, useState } from 'react';
import { api } from '../api/cliente.js';

const soportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const suscripcion = async () =>
  (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;

export default function AvisosPush() {
  const [mensaje, setMensaje] = useState('');
  const [comuna, setComuna] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [activos, setActivos] = useState(false);
  useEffect(() => {
    if (soportado())
      suscripcion()
        .then((s) => setActivos(Boolean(s)))
        .catch(() => {});
  }, []);

  async function activar() {
    setOcupado(true);
    try {
      if (!soportado()) throw new Error('Este navegador no admite avisos push.');
      if (comuna.trim().length < 2) throw new Error('Indica tu comuna para recibir avisos cercanos.');
      const { data } = await api.pushEstado();
      if (!data.disponible) throw new Error('Los avisos no están disponibles por ahora.');
      if ((await Notification.requestPermission()) !== 'granted')
        throw new Error('Permiso de notificaciones denegado. Puedes cambiarlo en los ajustes del navegador.');
      const registro = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const clave = data.clave.replace(/-/g, '+').replace(/_/g, '/');
      const bytes = Uint8Array.from(atob(clave + '='.repeat((4 - (clave.length % 4)) % 4)), (c) =>
        c.charCodeAt(0),
      );
      const sub =
        (await registro.pushManager.getSubscription()) ||
        (await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes }));
      await api.pushGuardar({ ...sub.toJSON(), comuna });
      setActivos(true);
      setMensaje(`Avisos activados para ${comuna.trim()}.`);
    } catch (e) {
      setMensaje(e.message);
    } finally {
      setOcupado(false);
    }
  }

  async function desactivar() {
    setOcupado(true);
    try {
      const s = await suscripcion();
      if (s) {
        await api.pushEliminar(s.endpoint);
        await s.unsubscribe();
      }
      setActivos(false);
      setMensaje('Avisos desactivados.');
    } catch (e) {
      setMensaje(e.message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="avisos-push" aria-labelledby="avisos-push-titulo">
      <p className="avisos-push__texto">
        <strong id="avisos-push-titulo">Avisos en este dispositivo</strong>
        {activos
          ? 'Te avisamos cuando llegue una solicitud de tu comuna.'
          : 'Recibe una notificación cuando llegue una solicitud de tu comuna.'}
      </p>
      {!activos && (
        <label>
          Comuna
          <CampoComuna
            value={comuna}
            onChange={(e) => setComuna(e.target.value)}
            placeholder="Ej.: Valparaíso"
          />
        </label>
      )}
      <button
        type="button"
        className="boton boton--chico boton--secundario"
        disabled={ocupado}
        onClick={activos ? desactivar : activar}
      >
        {ocupado ? 'Un momento…' : activos ? 'Desactivar avisos' : 'Activar avisos'}
      </button>
      {mensaje && <p role="status">{mensaje}</p>}
    </section>
  );
}
