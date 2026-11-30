import { useId } from 'react';

const frecuentes = ['Valparaíso', 'Viña del Mar', 'Concón', 'Quilpué', 'Villa Alemana'];

export default function CampoComuna(props) {
  const lista = useId();
  return (
    <>
      <input className="entrada" maxLength={100} required {...props} list={lista} />
      <datalist id={lista}>
        {frecuentes.map((nombre) => (
          <option key={nombre} value={nombre} />
        ))}
      </datalist>
    </>
  );
}
