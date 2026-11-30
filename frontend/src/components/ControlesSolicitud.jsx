import { useState } from 'react';
import { Dialogo } from './Piezas.jsx';

// Controles de solicitudes: los estados son informativos y las acciones son botones.
const TRAZOS = {
  Pendiente: 'M12 7v5l3 2',
  Aceptada: 'M8 12l3 3 5-6',
  Finalizada: 'M7 12l3 3 7-7',
  Rechazada: 'M8 8l8 8M16 8l-8 8',
  Cancelada: 'M5 5l14 14',
  Calificar: 'M12 3l3 6 6 1-4.5 4.5 1 6.5-5.5-3-5.5 3 1-6.5L3 10l6-1z',
  Eliminar: 'M8 8v10h8V8M6 6h12M10 6V4h4v2',
};

function Icono({ nombre }) {
  return (
    <svg
      className="control-solicitud__icono"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {nombre !== 'Calificar' && nombre !== 'Eliminar' && <circle cx="12" cy="12" r="9" />}
      <path d={TRAZOS[nombre]} />
    </svg>
  );
}

export function Insignia({ estado, grande = false }) {
  return (
    <span className={`timbre timbre--${estado?.toLowerCase()}${grande ? ' timbre--grande' : ''}`}>
      <Icono nombre={estado} />
      <span className="visualmente-oculto">Estado: </span>
      {estado}
    </span>
  );
}

const ICONOS_ACCION = {
  Aceptar: 'Aceptada',
  Rechazar: 'Rechazada',
  Cancelar: 'Cancelada',
  Finalizar: 'Finalizada',
};

export function BotonAccion({
  accion,
  variante = 'primario',
  etiqueta,
  confirmacion,
  onClick,
  disabled = false,
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`boton boton--chico boton-accion${variante === 'primario' ? '' : ` boton--${variante}`}`}
        aria-label={etiqueta || accion}
        disabled={disabled}
        onClick={(evento) => {
          if (confirmacion) setAbierto(true);
          else onClick?.(evento);
        }}
      >
        <Icono nombre={ICONOS_ACCION[accion] || accion} />
        {accion}
      </button>
      {abierto && (
        <Dialogo
          abierto
          alCerrar={() => setAbierto(false)}
          titulo={accion}
          descripcion={confirmacion}
          ancho={480}
        >
          <div className="formulario__acciones">
            <button type="button" className="boton boton--secundario" onClick={() => setAbierto(false)}>
              Volver
            </button>
            <button
              type="button"
              className="boton"
              onClick={() => {
                setAbierto(false);
                onClick?.();
              }}
            >
              Confirmar
            </button>
          </div>
        </Dialogo>
      )}
    </>
  );
}
