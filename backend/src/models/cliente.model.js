import { guardarUsuario, sql } from '../config/postgres.js';
import { coleccion } from '../config/mongo.js';
import { conflicto, reglaDeNegocio } from '../utils/http.js';
import { aDia, aFecha, esMayorDeEdad } from './reglas.js';
import { Usuario } from './usuario.model.js';

const ficha = (u) => ({
  rut_cliente: u._id, nombre: u.nombre, email: u.email, telefono: u.telefono ?? null,
  fecha_nacimiento: aDia(u.fecha_nacimiento), fecha_registro: u.fecha_registro,
});

export const Cliente = {
  // Lista para el administrador, con cuántas solicitudes tiene cada cliente.
  async listar() {
    return (await sql(`SELECT u.rut AS rut_cliente,u.nombre,u.email,count(s.id_solicitud)::int AS total_solicitudes
      FROM usuarios u LEFT JOIN solicitudes s ON s.rut_cliente=u.rut WHERE 'cliente'=ANY(u.roles)
      GROUP BY u.rut ORDER BY u.nombre`)).rows;
  },
  async buscar(rut) {
    const { rows: [u] } = await sql("SELECT rut AS rut_cliente,nombre,email,telefono,fecha_nacimiento,fecha_registro FROM usuarios WHERE rut=$1 AND 'cliente'=ANY(roles)", [rut]);
    return u ? { ...u, fecha_nacimiento: aDia(u.fecha_nacimiento) } : null;
  },
  async actualizar(rut, d) {
    const actual = await this.buscar(rut);
    if (!actual) return null;
    const { rows: [u] } = await sql("UPDATE usuarios SET nombre=$1,email=$2,telefono=$3 WHERE rut=$4 AND 'cliente'=ANY(roles) RETURNING rut", [d.nombre,d.email,d.telefono ?? null,rut]);
    const usuarios = await coleccion('usuarios');
    await usuarios.updateOne({ _id: rut }, { $set: { nombre: d.nombre,email: d.email,telefono: d.telefono ?? null } });
    return this.buscar(u.rut);
  },
  async eliminar(rut) {
    const { rows: [u] } = await sql("DELETE FROM usuarios WHERE rut=$1 AND roles=ARRAY['cliente']::text[] RETURNING rut AS rut_cliente", [rut]);
    if (!u) {
      if (await this.buscar(rut)) throw conflicto('La cuenta tiene otros roles.');
      return null;
    }
    const usuarios = await coleccion('usuarios');
    await usuarios.deleteOne({ _id: rut });
    return u;
  },

  // Solo mayores de 18 años. Se valida aquí (422 con mensaje claro) y además
  // el validador de la colección lo garantiza con $expr.
  async crear(d) {
    if (!esMayorDeEdad(d.fecha_nacimiento)) {
      throw reglaDeNegocio('Para registrarte debes ser mayor de 18 años.', [
        { campo: 'fecha_nacimiento', mensaje: 'Debes tener al menos 18 años.' },
      ]);
    }
    const usuarios = await coleccion('usuarios');
    if (await usuarios.countDocuments({ _id: d.rut_cliente }, { limit: 1 })) {
      throw conflicto('Ya existe una cuenta con ese RUT. Inicia sesión con tu correo.');
    }
    const doc = {
      _id: d.rut_cliente, nombre: d.nombre, email: d.email, telefono: d.telefono ?? null,
      fecha_nacimiento: aFecha(d.fecha_nacimiento),
      roles: ['cliente'], fecha_registro: new Date(),
    };
    const hash = await Usuario.hashContrasena(d.contrasena);
    await usuarios.insertOne(doc);
    try {
      await guardarUsuario(doc, hash);
    } catch (error) {
      await usuarios.deleteOne({ _id: doc._id });
      throw error;
    }
    return { rut_cliente: doc._id, nombre: doc.nombre, fecha_registro: doc.fecha_registro };
  },
};
