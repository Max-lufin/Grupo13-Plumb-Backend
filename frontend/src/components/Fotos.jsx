import { Dialogo } from './Piezas.jsx';
import { useEffect, useState } from 'react';
import { api } from '../api/cliente.js';
export async function subirFotos(ruta, archivos) {
  for (const archivo of archivos) {
    const { data } = await api.prepararFoto(ruta, { tipo: archivo.type, tamano: archivo.size });
    try {
      const r = await fetch(data.url, {
        method: 'PUT',
        headers: { 'Content-Type': archivo.type },
        body: archivo,
      });
      if (!r.ok) throw new Error('R2 rechazó el archivo. Revisa la conexión y la configuración CORS.');
      await api.confirmarFoto(ruta, data.clave);
    } catch (e) {
      await api.quitarFoto(ruta, data.clave).catch(() => {});
      throw e;
    }
  }
}
export function ElegirFotos({ archivos, cambiar, maximo = 3, disabled = false }) {
  const [error, setError] = useState('');
  const [disponible, setDisponible] = useState(false);
  const [vistas, setVistas] = useState([]);
  useEffect(() => {
    api
      .fotosEstado()
      .then((r) => {
        setDisponible(r.data.disponible);
        setError(r.data.mensaje);
      })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    const urls = archivos.map((a) => URL.createObjectURL(a));
    setVistas(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [archivos]);
  return (
    <div className="campo">
      <label>
        Fotos (hasta {maximo}, JPG/PNG/WebP, 3 MB cada una)
        <input
          className="entrada"
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          disabled={disabled || !disponible}
          onChange={(e) => {
            const lista = Array.from(e.target.files);
            if (
              lista.length > maximo ||
              lista.some(
                (a) =>
                  !['image/jpeg', 'image/png', 'image/webp'].includes(a.type) || a.size > 3145728 || !a.size,
              )
            ) {
              setError(`Selecciona hasta ${maximo} imágenes de hasta 3 MB.`);
              e.target.value = '';
              return;
            }
            cambiar(lista);
            setError('');
          }}
        />
      </label>
      {error && <p role="status">{error}</p>}
      <div className="galeria-fotos">
        {vistas.map((u, i) => (
          <img key={u} src={u} alt={`Vista previa ${i + 1}`} />
        ))}
      </div>
    </div>
  );
}
export function GaleriaFotos({ ruta, editar = false, maximo = 10, titulo }) {
  const [fotos, setFotos] = useState([]);
  const [archivos, setArchivos] = useState([]);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [fotoAQuitar, setFotoAQuitar] = useState(null);
  const cargar = () =>
    api
      .fotos(ruta)
      .then((r) => setFotos(r.data))
      .catch((e) => setError(e.message));
  useEffect(() => {
    cargar();
  }, [ruta]);
  if (!editar && !fotos.length && !error) return null; // sin fotos no se muestra nada en modo lectura
  return (
    <section aria-label={titulo || 'Fotos'}>
      {titulo && <h3>{titulo}</h3>}
      <div className="galeria-fotos">
        {fotos.map((f, i) => (
          <figure key={f.clave}>
            <a href={f.url} target="_blank" rel="noreferrer">
              <img src={f.url} alt={`Foto del trabajo ${i + 1}`} loading="lazy" />
            </a>
            {editar && (
              <button
                className="boton boton--secundario"
                disabled={ocupado}
                aria-label={`Quitar foto ${i + 1}`}
                onClick={() => setFotoAQuitar(f)}
              >
                Quitar foto
              </button>
            )}
          </figure>
        ))}
      </div>
      {editar && (
        <>
          <ElegirFotos
            archivos={archivos}
            cambiar={setArchivos}
            maximo={maximo - fotos.length}
            disabled={ocupado}
          />
          <button
            type="button"
            className="boton"
            disabled={ocupado || !archivos.length}
            onClick={async () => {
              setOcupado(true);
              setError('');
              try {
                await subirFotos(ruta, archivos);
                setArchivos([]);
              } catch (e) {
                setError(e.message);
              } finally {
                await cargar();
                setOcupado(false);
              }
            }}
          >
            {ocupado ? 'Subiendo…' : 'Guardar fotos'}
          </button>
        </>
      )}
      {fotoAQuitar && (
        <Dialogo
          abierto
          titulo="Quitar foto"
          descripcion="¿Quieres quitar esta foto de la galería?"
          alCerrar={() => setFotoAQuitar(null)}
          ancho={480}
        >
          <div className="formulario__acciones">
            <button type="button" className="boton boton--secundario" onClick={() => setFotoAQuitar(null)}>
              Volver
            </button>
            <button
              type="button"
              className="boton boton--peligro"
              disabled={ocupado}
              onClick={async () => {
                setOcupado(true);
                setFotoAQuitar(null);
                try {
                  await api.quitarFoto(ruta, fotoAQuitar.clave);
                  await cargar();
                } catch (e) {
                  setError(e.message);
                } finally {
                  setOcupado(false);
                }
              }}
            >
              Quitar foto
            </button>
          </div>
        </Dialogo>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
