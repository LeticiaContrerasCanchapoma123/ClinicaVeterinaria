/* ============================================================
   FACTURACION.JS — Realiza CU-09 (Gestionar pago + Emisión de
   comprobante digital), CU-05 (Ver movimiento de pagos, lado
   cliente) y CU-10 (Gestionar usuarios y roles, lado admin).
   Equivalente de ControladorFacturacion + ServicioFacturacion +
   GeneradorComprobante + ControladorAdmin en la Vista.
   ============================================================ */

/* ---------- CU-09: Gestionar pago (recepción) ---------- */
function citasListasParaCobro(db) {
  return db.citas.filter(c => {
    const h = db.historiales.find(x => x.id_cita === c.id_cita);
    const yaPagada = db.pagos.some(p => p.id_cita === c.id_cita);
    return h && h.diagnostico !== '' && !yaPagada;
  });
}
function renderPagosRecepcion() {
  const db = getDB();
  const listas = citasListasParaCobro(db);
  const select = document.getElementById('pagoCita');
  select.innerHTML = listas.length
    ? listas.map(c => { const m = pacienteDeCita(db, c); const cl = db.clientes.find(x => x.id_cliente === m.id_cliente); return `<option value="${c.id_cita}">${m.nombre} (${cl.nombre} ${cl.apellido}) — ${fmtFecha(c.fecha_hora)}</option>`; }).join('')
    : `<option value="">— No hay consultas concluidas por facturar —</option>`;

  const filas = [...db.pagos].reverse().slice(0, 8).map(p => {
    const cita = db.citas.find(c => c.id_cita === p.id_cita);
    const m = pacienteDeCita(db, cita);
    const cl = db.clientes.find(x => x.id_cliente === m.id_cliente);
    return `<tr><td>${cl.nombre} ${cl.apellido}</td><td>S/ ${p.monto_total.toFixed(2)}</td><td>${p.nro_comprobante}</td></tr>`;
  }).join('');
  document.getElementById('tablaPagosRecepcion').innerHTML = filas || `<tr><td colspan="3"><div class="empty-state">Sin pagos registrados aún.</div></td></tr>`;
}
function registrarPago(e) {
  e.preventDefault();
  const db = getDB();
  const idCita = parseInt(document.getElementById('pagoCita').value);
  if (!idCita) { mostrarToast('No hay una consulta concluida seleccionada.'); return false; }
  const monto = parseFloat(document.getElementById('pagoMonto').value);
  const metodo = document.getElementById('pagoMetodo').value;
  const nroComprobante = 'BV-' + String(nextId(db, 'pago')).padStart(4, '0');

  db.pagos.push({ id_pago: db._nextId.pago - 1, id_cita: idCita, monto_total: monto, metodo_pago: metodo, estado: 'COMPLETADO', fecha_pago: new Date().toISOString(), nro_comprobante: nroComprobante });
  db.citas.find(c => c.id_cita === idCita).estado = 'COMPLETADA';
  saveDB(db);
  e.target.reset();
  mostrarToast(`Pago registrado. Comprobante ${nroComprobante} publicado en el panel del cliente.`);
  renderPagosRecepcion();
  return false;
}

/* ---------- CU-05: Ver movimiento de pagos (cliente) ---------- */
function renderPagosCliente() {
  const db = getDB(); const cliente = getClienteActual();
  const idsMascotas = db.mascotas.filter(m => m.id_cliente === cliente.id_cliente).map(m => m.id_mascota);
  const idsCitas = db.citas.filter(c => idsMascotas.includes(c.id_mascota)).map(c => c.id_cita);
  const pagos = db.pagos.filter(p => idsCitas.includes(p.id_cita)).sort((a, b) => new Date(b.fecha_pago) - new Date(a.fecha_pago));

  document.getElementById('tablaPagosCliente').innerHTML = pagos.length
    ? pagos.map(p => `<tr>
        <td>${fmtFecha(p.fecha_pago)}</td>
        <td>Consulta veterinaria</td>
        <td>S/ ${p.monto_total.toFixed(2)}</td>
        <td>${p.metodo_pago}</td>
        <td><span class="pill pill-completada">${p.estado}</span></td>
        <td>${p.nro_comprobante}</td>
      </tr>`).join('')
    : `<tr><td colspan="6"><div class="empty-state"><div class="ico">💳</div>Aún no tienes pagos registrados.</div></td></tr>`;
}

/* ---------- CU-10: Gestionar usuarios y roles (admin) ---------- */
function renderUsuarios() {
  const db = getDB();
  const filas = db.usuarios.map(u => `
    <tr>
      <td>${u.correo}</td>
      <td>${ROLE_LABEL[u.rol]}</td>
      <td>${u.estado ? '<span class="pill pill-confirmada">Activo</span>' : '<span class="pill pill-cancelada">Inactivo</span>'}</td>
      <td>${new Date(u.fecha_registro).toLocaleDateString('es-PE')}</td>
      <td><button class="btn btn-ghost btn-sm" onclick="toggleUsuario(${u.id_usuario})">${u.estado ? 'Desactivar' : 'Activar'}</button></td>
    </tr>`).join('');
  document.getElementById('tablaUsuarios').innerHTML = filas;
}
function toggleUsuario(idUsuario) {
  const db = getDB();
  const u = db.usuarios.find(x => x.id_usuario === idUsuario);
  if (u.estado && u.rol !== 'ADMIN') {
    mostrarToast('Usuario con registros activos: se desactivó la cuenta en lugar de eliminarla.');
  }
  u.estado = !u.estado;
  saveDB(db);
  renderUsuarios();
}
function abrirModalUsuario() {
  abrirModal(`
    <h3>Nuevo usuario del sistema</h3>
    <form onsubmit="return guardarUsuario(event)">
      <div class="field"><label>Correo electrónico</label><input type="email" id="uCorreo" required></div>
      <div class="field"><label>Contraseña temporal</label><input type="text" id="uPass" required value="oasis123"></div>
      <div class="field"><label>Rol</label>
        <select id="uRol">
          <option value="RECEPCIONISTA">Recepcionista</option>
          <option value="MEDICO">Médico Veterinario</option>
          <option value="ADMIN">Administrador del Sistema</option>
        </select>
      </div>
      <div class="field-row">
        <div class="field"><label>Nombre</label><input type="text" id="uNombre" required></div>
        <div class="field"><label>Apellido</label><input type="text" id="uApellido" required></div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" onclick="cerrarModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Crear usuario</button>
      </div>
    </form>`);
}
function guardarUsuario(e) {
  e.preventDefault();
  const db = getDB();
  const correo = document.getElementById('uCorreo').value.trim().toLowerCase();
  if (db.usuarios.some(u => u.correo.toLowerCase() === correo)) { mostrarToast('Ese correo ya está registrado.'); return false; }

  const idUsuario = nextId(db, 'usuario');
  const rol = document.getElementById('uRol').value;
  db.usuarios.push({ id_usuario: idUsuario, correo, contrasena: document.getElementById('uPass').value, rol, estado: true, fecha_registro: new Date().toISOString() });
  if (rol === 'MEDICO') {
    db.medicos.push({ id_medico: idUsuario, id_usuario: idUsuario, nombre: document.getElementById('uNombre').value.trim(), apellido: document.getElementById('uApellido').value.trim(), especialidad: 'Medicina General', nro_colegiatura: 'MV-' + idUsuario });
  }
  saveDB(db); cerrarModal(); renderUsuarios();
  mostrarToast('Usuario creado y permisos aplicados.');
  return false;
}
