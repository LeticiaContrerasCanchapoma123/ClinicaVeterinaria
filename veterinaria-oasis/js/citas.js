/* ============================================================
   CITAS.JS — Realiza CU-06(mascotas), CU-03 (Agendar cita en línea),
   CU-04 (Ver historial - vista resumen) y, del lado de recepción,
   la confirmación de citas y el registro de llegada del paciente.
   Equivalente de ControladorCitas + ServicioCitas en la Vista.
   ============================================================ */

function sesionActual() { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); }
function getClienteActual() {
  const db = getDB(); const s = sesionActual();
  return db.clientes.find(c => c.id_usuario === s.id_usuario);
}
function fmtFecha(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('es-PE', { day: '2-digit', month: 'short' }) + ' · ' + d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
}
function pill(estado) {
  const map = { PENDIENTE: 'pendiente', CONFIRMADA: 'confirmada', COMPLETADA: 'completada', CANCELADA: 'cancelada' };
  return `<span class="pill pill-${map[estado] || 'pendiente'}">${estado}</span>`;
}

/* ---------- Inicio del cliente ---------- */
function renderClienteInicio() {
  const db = getDB(); const cliente = getClienteActual();
  const misMascotas = db.mascotas.filter(m => m.id_cliente === cliente.id_cliente);
  const idsMascotas = misMascotas.map(m => m.id_mascota);
  const misCitas = db.citas.filter(c => idsMascotas.includes(c.id_mascota));
  const pendientes = misCitas.filter(c => c.estado === 'PENDIENTE' || c.estado === 'CONFIRMADA');
  const pagosPend = db.pagos.filter(p => idsMascotas.includes(db.citas.find(c => c.id_cita === p.id_cita)?.id_mascota) && p.estado === 'PENDIENTE');

  document.getElementById('clienteResumen').innerHTML = `
    <div class="card stat accent-teal"><div class="num">${misMascotas.length}</div><div class="label">Mascotas registradas</div></div>
    <div class="card stat accent-purple"><div class="num">${pendientes.length}</div><div class="label">Citas próximas</div></div>
    <div class="card stat accent-orange"><div class="num">${pagosPend.length}</div><div class="label">Pagos pendientes</div></div>`;

  const filas = misCitas.filter(c => c.estado !== 'CANCELADA').sort((a, b) => new Date(a.fecha_hora) - new Date(b.fecha_hora))
    .map(c => {
      const m = db.mascotas.find(x => x.id_mascota === c.id_mascota);
      return `<tr><td>${m.nombre}</td><td>${fmtFecha(c.fecha_hora)}</td><td>${c.motivo}</td><td>${pill(c.estado)}</td></tr>`;
    }).join('');
  document.getElementById('clienteProximasCitas').innerHTML = filas || `<tr><td colspan="4"><div class="empty-state"><div class="ico">📅</div>Aún no tienes citas registradas.</div></td></tr>`;
}

/* ---------- CU-06: Gestionar mascotas ---------- */
function renderMascotas() {
  const db = getDB(); const cliente = getClienteActual();
  const mascotas = db.mascotas.filter(m => m.id_cliente === cliente.id_cliente);
  const cont = document.getElementById('listaMascotas');
  cont.innerHTML = mascotas.map(m => `
    <div class="card">
      <h3>${m.especie === 'Perro' ? '🐶' : '🐱'} ${m.nombre}</h3>
      <p style="font-size:.85rem;color:var(--teal-700);margin:0 0 6px;">${m.raza} · ${m.peso} kg</p>
      <p style="font-size:.8rem;color:var(--teal-700);">Nacimiento: ${m.fecha_nacimiento}</p>
      ${m.alergias ? `<div class="tag-input-list"><span class="chip">⚠ Alergia: ${m.alergias}</span></div>` : ''}
    </div>`).join('') || `<div class="empty-state"><div class="ico">🐾</div>Todavía no registras mascotas.</div>`;
}

function abrirModalMascota() {
  abrirModal(`
    <h3>Registrar mascota</h3>
    <form onsubmit="return guardarMascota(event)">
      <div class="field"><label>Nombre</label><input type="text" id="mNombre" required></div>
      <div class="field-row">
        <div class="field"><label>Especie</label><select id="mEspecie"><option>Perro</option><option>Gato</option><option>Otro</option></select></div>
        <div class="field"><label>Raza</label><input type="text" id="mRaza" required></div>
      </div>
      <div class="field-row">
        <div class="field"><label>Fecha de nacimiento</label><input type="date" id="mNacimiento" required></div>
        <div class="field"><label>Peso (kg)</label><input type="number" step="0.1" id="mPeso" required></div>
      </div>
      <div class="field"><label>Alergias conocidas (opcional)</label><input type="text" id="mAlergias" placeholder="Ej. Penicilina"></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" onclick="cerrarModal()">Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar mascota</button>
      </div>
    </form>`);
}
function guardarMascota(e) {
  e.preventDefault();
  const db = getDB(); const cliente = getClienteActual();
  db.mascotas.push({
    id_mascota: nextId(db, 'mascota'), id_cliente: cliente.id_cliente,
    nombre: document.getElementById('mNombre').value.trim(),
    especie: document.getElementById('mEspecie').value,
    raza: document.getElementById('mRaza').value.trim(),
    fecha_nacimiento: document.getElementById('mNacimiento').value,
    peso: parseFloat(document.getElementById('mPeso').value),
    alergias: document.getElementById('mAlergias').value.trim(),
  });
  saveDB(db); cerrarModal(); renderMascotas(); mostrarToast('Mascota registrada correctamente 🐾');
  return false;
}

/* ---------- CU-03: Agendar cita en línea ---------- */
function renderCitasCliente() {
  const db = getDB(); const cliente = getClienteActual();
  const mascotas = db.mascotas.filter(m => m.id_cliente === cliente.id_cliente);
  const select = document.getElementById('citaMascota');
  select.innerHTML = mascotas.length
    ? mascotas.map(m => `<option value="${m.id_mascota}">${m.nombre}</option>`).join('')
    : `<option value="">— Registra una mascota primero —</option>`;

  const idsMascotas = mascotas.map(m => m.id_mascota);
  const filas = db.citas.filter(c => idsMascotas.includes(c.id_mascota))
    .sort((a, b) => new Date(b.fecha_hora) - new Date(a.fecha_hora))
    .map(c => {
      const m = db.mascotas.find(x => x.id_mascota === c.id_mascota);
      return `<tr><td>${m.nombre}</td><td>${fmtFecha(c.fecha_hora)}</td><td>${pill(c.estado)}</td></tr>`;
    }).join('');
  document.getElementById('tablaMisCitas').innerHTML = filas || `<tr><td colspan="3"><div class="empty-state">Sin citas registradas todavía.</div></td></tr>`;
}

function agendarCita(e) {
  e.preventDefault();
  const db = getDB();
  const idMascota = parseInt(document.getElementById('citaMascota').value);
  if (!idMascota) { mostrarToast('Primero registra una mascota.'); return false; }
  const fecha = document.getElementById('citaFecha').value;
  const hora = document.getElementById('citaHora').value;
  const fechaHora = `${fecha}T${hora}`;

  // Verificación de disponibilidad simplificada: mismo médico + misma fecha/hora exacta
  const choque = db.citas.some(c => c.id_medico === 1 && c.fecha_hora === fechaHora && c.estado !== 'CANCELADA');
  if (choque) { mostrarToast('Ese horario ya está ocupado. Elige otro horario disponible.'); return false; }

  db.citas.push({
    id_cita: nextId(db, 'cita'), id_mascota: idMascota, id_medico: 1,
    fecha_hora: fechaHora, motivo: document.getElementById('citaMotivo').value.trim(),
    estado: 'PENDIENTE', canal: 'WEB',
  });
  saveDB(db);
  e.target.reset();
  renderCitasCliente();
  mostrarToast('Cita solicitada. Quedó en estado Pendiente hasta la confirmación de recepción.');
  return false;
}

/* ---------- CU-04: Ver historial clínico (vista del cliente) ---------- */
function renderHistorialClienteInit() {
  const db = getDB(); const cliente = getClienteActual();
  const mascotas = db.mascotas.filter(m => m.id_cliente === cliente.id_cliente);
  document.getElementById('historialMascotaSelect').innerHTML = mascotas.map(m => `<option value="${m.id_mascota}">${m.nombre}</option>`).join('');
  renderHistorialCliente();
}
function renderHistorialCliente() {
  const db = getDB();
  const idMascota = parseInt(document.getElementById('historialMascotaSelect').value);
  const citasMascota = db.citas.filter(c => c.id_mascota === idMascota && c.estado === 'COMPLETADA');
  const cont = document.getElementById('historialClienteLista');

  if (!citasMascota.length) {
    cont.innerHTML = `<div class="empty-state"><div class="ico">📋</div>Esta mascota aún no tiene consultas registradas.</div>`;
    return;
  }
  cont.innerHTML = citasMascota.map(cita => {
    const h = db.historiales.find(h => h.id_cita === cita.id_cita);
    const recetas = h ? db.recetas.filter(r => r.id_historial === h.id_historial) : [];
    return `<div class="card accent-teal">
      <h3>${fmtFecha(cita.fecha_hora)} — ${cita.motivo}</h3>
      ${h ? `
        <p><strong>Diagnóstico:</strong> ${h.diagnostico}</p>
        <p><strong>Tratamiento:</strong> ${h.tratamiento}</p>
        ${h.observaciones ? `<p><strong>Observaciones:</strong> ${h.observaciones}</p>` : ''}
        ${recetas.map(r => `<div class="tag-input-list"><span class="chip">💊 ${r.medicamento} — ${r.dosis}, ${r.frecuencia}</span></div>`).join('')}
        <button class="btn btn-ghost btn-sm" style="margin-top:10px;" onclick="mostrarToast('La exportación en PDF se conecta al backend real.')">⬇ Descargar receta en PDF</button>
      ` : `<p style="color:var(--teal-700);font-size:.85rem;">Consulta completada, historial en proceso de carga.</p>`}
    </div>`;
  }).join('');
}

/* ============================================================
   VISTA RECEPCIONISTA
   ============================================================ */

/* ---------- CU-07: Confirmar cita ---------- */
function renderCitasRecepcion() {
  const db = getDB();
  const filas = db.citas.filter(c => c.estado === 'PENDIENTE')
    .sort((a, b) => new Date(a.fecha_hora) - new Date(b.fecha_hora))
    .map(c => {
      const m = db.mascotas.find(x => x.id_mascota === c.id_mascota);
      const cl = db.clientes.find(x => x.id_cliente === m.id_cliente);
      return `<tr>
        <td>${cl.nombre} ${cl.apellido}</td><td>${m.nombre}</td><td>${fmtFecha(c.fecha_hora)}</td><td>${c.motivo}</td><td>${pill(c.estado)}</td>
        <td>
          <button class="btn btn-primary btn-sm" onclick="resolverCita(${c.id_cita},'CONFIRMADA')">Confirmar</button>
          <button class="btn btn-ghost btn-sm" onclick="resolverCita(${c.id_cita},'CANCELADA')">Rechazar</button>
        </td>
      </tr>`;
    }).join('');
  document.getElementById('tablaCitasRecepcion').innerHTML = filas || `<tr><td colspan="6"><div class="empty-state"><div class="ico">✅</div>No hay citas pendientes de confirmación.</div></td></tr>`;
}
function resolverCita(idCita, nuevoEstado) {
  const db = getDB();
  const cita = db.citas.find(c => c.id_cita === idCita);
  cita.estado = nuevoEstado;
  saveDB(db);
  renderCitasRecepcion();
  mostrarToast(nuevoEstado === 'CONFIRMADA' ? 'Cita confirmada y notificada al cliente.' : 'Cita rechazada.');
}

/* ---------- Registrar llegada de paciente (habilita triaje) ---------- */
function renderLlegadas() {
  const db = getDB();
  const filas = db.citas.filter(c => c.estado === 'CONFIRMADA')
    .sort((a, b) => new Date(a.fecha_hora) - new Date(b.fecha_hora))
    .map(c => {
      const m = db.mascotas.find(x => x.id_mascota === c.id_mascota);
      const med = db.medicos.find(x => x.id_medico === c.id_medico);
      return `<tr>
        <td>${m.nombre}</td><td>${fmtFecha(c.fecha_hora)}</td><td>Dr(a). ${med.nombre} ${med.apellido}</td>
        <td>${c.llego ? '<span class="pill pill-confirmada">En clínica</span>' : '<span class="pill pill-pendiente">Aún no llega</span>'}</td>
        <td>${c.llego ? '—' : `<button class="btn btn-orange btn-sm" onclick="registrarLlegada(${c.id_cita})">Registrar llegada</button>`}</td>
      </tr>`;
    }).join('');
  document.getElementById('tablaLlegadas').innerHTML = filas || `<tr><td colspan="5"><div class="empty-state">No hay citas confirmadas para hoy.</div></td></tr>`;
}
function registrarLlegada(idCita) {
  const db = getDB();
  db.citas.find(c => c.id_cita === idCita).llego = true;
  saveDB(db);
  renderLlegadas();
  mostrarToast('Llegada registrada. El paciente ya está habilitado para triaje.');
}
