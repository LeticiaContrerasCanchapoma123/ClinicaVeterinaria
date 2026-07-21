/* ============================================================
   CLINICO.JS — Realiza CU-06 (Registrar triaje), CU-07 (Gestionar
   historial clínico) y CU-08 (Generar receta), incluyendo las
   extensiones «Alerta de antecedentes críticos» y «Advertencia de
   contraindicación». Equivalente de ControladorHistorial +
   ServicioTriaje + ServicioAlertas + ServicioContraindicaciones.
   ============================================================ */

function pacienteDeCita(db, cita) { return db.mascotas.find(m => m.id_mascota === cita.id_mascota); }

/* ---------- CU-06: Registrar triaje ---------- */
function renderTriajeInit() {
  const db = getDB();
  const candidatas = db.citas.filter(c => c.estado === 'CONFIRMADA' && c.llego && !c.triaje);
  const select = document.getElementById('triajeCitaSelect');
  select.innerHTML = candidatas.length
    ? candidatas.map(c => { const m = pacienteDeCita(db, c); return `<option value="${c.id_cita}">${m.nombre} — ${fmtFecha(c.fecha_hora)}</option>`; }).join('')
    : `<option value="">— No hay pacientes en sala de espera —</option>`;
  cargarAlertaTriaje();
}
function cargarAlertaTriaje() {
  const db = getDB();
  const idCita = parseInt(document.getElementById('triajeCitaSelect').value);
  const box = document.getElementById('alertaTriaje');
  const cita = db.citas.find(c => c.id_cita === idCita);
  if (!cita) { box.innerHTML = ''; return; }
  const m = pacienteDeCita(db, cita);
  box.innerHTML = m.alergias
    ? `<div class="alert-box crit"><span class="ico">⚠️</span><div><strong>Alerta de antecedente crítico:</strong> ${m.nombre} tiene alergia registrada a <strong>${m.alergias}</strong>.</div></div>`
    : `<div class="alert-box"><span class="ico">ℹ️</span><div>Sin alergias ni antecedentes críticos registrados para ${m.nombre}.</div></div>`;
}
function registrarTriaje(e) {
  e.preventDefault();
  const db = getDB();
  const idCita = parseInt(document.getElementById('triajeCitaSelect').value);
  if (!idCita) { mostrarToast('Selecciona un paciente en sala de espera.'); return false; }
  const peso = parseFloat(document.getElementById('triajePeso').value);
  const temp = parseFloat(document.getElementById('triajeTemp').value);
  const frec = parseInt(document.getElementById('triajeFrec').value);

  db.historiales.push({ id_historial: nextId(db, 'historial'), id_cita: idCita, peso_consulta: peso, temperatura: temp, frec_cardiaca: frec, diagnostico: '', tratamiento: '', observaciones: '' });
  db.citas.find(c => c.id_cita === idCita).triaje = true;
  saveDB(db);
  e.target.reset();

  const fueraDeRango = temp < 37.5 || temp > 39.5 || frec < 60 || frec > 160;
  mostrarToast(fueraDeRango ? '⚠ Triaje guardado — signos vitales fuera de rango normal, revisar con prioridad.' : 'Triaje guardado. Consulta habilitada.');
  renderTriajeInit();
  return false;
}

/* ---------- CU-07: Gestionar historial clínico ---------- */
function renderHistorialMedicoInit() {
  const db = getDB();
  const candidatas = db.citas.filter(c => c.triaje && (db.historiales.find(h => h.id_cita === c.id_cita)?.diagnostico === ''));
  const select = document.getElementById('historialMedicoSelect');
  select.innerHTML = candidatas.length
    ? candidatas.map(c => { const m = pacienteDeCita(db, c); return `<option value="${c.id_cita}">${m.nombre} — ${fmtFecha(c.fecha_hora)}</option>`; }).join('')
    : `<option value="">— No hay consultas activas —</option>`;
  renderHistorialMedico();
}
function renderHistorialMedico() {
  const db = getDB();
  const idCita = parseInt(document.getElementById('historialMedicoSelect').value);
  const alertaBox = document.getElementById('historialMedicoAlertas');
  const timeline = document.getElementById('historialMedicoTimeline');
  const cita = db.citas.find(c => c.id_cita === idCita);

  if (!cita) { alertaBox.innerHTML = ''; timeline.innerHTML = ''; return; }
  const m = pacienteDeCita(db, cita);
  const h = db.historiales.find(x => x.id_cita === idCita);

  alertaBox.innerHTML = m.alergias
    ? `<div class="alert-box crit"><span class="ico">🚨</span><div><strong>${m.nombre}</strong> registra alergia a <strong>${m.alergias}</strong>. Revisar antes de prescribir.</div></div>`
    : '';

  // Historial previo (consultas completadas anteriores de la misma mascota)
  const previas = db.citas.filter(c => c.id_mascota === m.id_mascota && c.estado === 'COMPLETADA');
  timeline.innerHTML = previas.length
    ? `<h3 style="margin-top:6px;">Consultas anteriores de ${m.nombre}</h3>` + previas.map(c => {
        const hp = db.historiales.find(x => x.id_cita === c.id_cita);
        return `<div class="card"><h3 style="font-size:.95rem;">${fmtFecha(c.fecha_hora)}</h3><p style="font-size:.85rem;"><strong>Dx:</strong> ${hp?.diagnostico || '—'}</p></div>`;
      }).join('')
    : '';
}
function actualizarDiagnostico(e) {
  e.preventDefault();
  const db = getDB();
  const idCita = parseInt(document.getElementById('historialMedicoSelect').value);
  if (!idCita) { mostrarToast('Selecciona una consulta activa.'); return false; }
  const h = db.historiales.find(x => x.id_cita === idCita);
  h.diagnostico = document.getElementById('dxDiagnostico').value.trim();
  h.tratamiento = document.getElementById('dxTratamiento').value.trim();
  h.observaciones = document.getElementById('dxObservaciones').value.trim();

  const nuevaAlergia = document.getElementById('dxAlergias').value.trim();
  if (nuevaAlergia) {
    const cita = db.citas.find(c => c.id_cita === idCita);
    const m = pacienteDeCita(db, cita);
    m.alergias = nuevaAlergia;
  }
  saveDB(db);
  e.target.reset();
  mostrarToast('Historial clínico actualizado. Ya puedes generar la receta.');
  renderHistorialMedicoInit();
  return false;
}

/* ---------- CU-08: Generar receta ---------- */
function renderRecetaInit() {
  const db = getDB();
  const candidatas = db.citas.filter(c => {
    const h = db.historiales.find(x => x.id_cita === c.id_cita);
    return h && h.diagnostico !== '' && !db.recetas.some(r => r.id_historial === h.id_historial && r._final);
  });
  const select = document.getElementById('recetaPacienteSelect');
  select.innerHTML = candidatas.length
    ? candidatas.map(c => { const m = pacienteDeCita(db, c); return `<option value="${c.id_cita}">${m.nombre} — ${fmtFecha(c.fecha_hora)}</option>`; }).join('')
    : `<option value="">— No hay diagnósticos pendientes de receta —</option>`;
  chequearContraindicacion();
  renderRecetasEmitidas();
}
function chequearContraindicacion() {
  const db = getDB();
  const idCita = parseInt(document.getElementById('recetaPacienteSelect').value);
  const box = document.getElementById('alertaContraindicacion');
  const cita = db.citas.find(c => c.id_cita === idCita);
  if (!cita) { box.innerHTML = ''; return; }
  const m = pacienteDeCita(db, cita);
  box.innerHTML = m.alergias
    ? `<div class="alert-box crit"><span class="ico">⚠️</span><div><strong>Advertencia de contraindicación:</strong> verifica que el medicamento no interactúe con la alergia a <strong>${m.alergias}</strong> antes de confirmar.</div></div>`
    : '';
}
function generarReceta(e) {
  e.preventDefault();
  const db = getDB();
  const idCita = parseInt(document.getElementById('recetaPacienteSelect').value);
  if (!idCita) { mostrarToast('Selecciona un paciente con diagnóstico registrado.'); return false; }
  const h = db.historiales.find(x => x.id_cita === idCita);

  db.recetas.push({
    id_receta: nextId(db, 'receta'), id_historial: h.id_historial, id_medico: 1,
    medicamento: document.getElementById('rxMedicamento').value.trim(),
    dosis: document.getElementById('rxDosis').value.trim(),
    frecuencia: document.getElementById('rxFrecuencia').value.trim(),
    duracion: document.getElementById('rxDuracion').value.trim(),
    indicaciones: document.getElementById('rxIndicaciones').value.trim(),
    fecha: new Date().toISOString().slice(0, 10),
  });
  saveDB(db);
  e.target.reset();
  mostrarToast('Receta digital generada y publicada en el panel del cliente.');
  renderRecetaInit();
  return false;
}
function renderRecetasEmitidas() {
  const db = getDB();
  const idCita = parseInt(document.getElementById('recetaPacienteSelect').value);
  const cont = document.getElementById('recetasEmitidas');
  const cita = db.citas.find(c => c.id_cita === idCita);
  if (!cita) { cont.innerHTML = ''; return; }
  const h = db.historiales.find(x => x.id_cita === idCita);
  const recetas = db.recetas.filter(r => r.id_historial === h.id_historial);
  cont.innerHTML = recetas.length
    ? '<h3>Recetas emitidas en esta consulta</h3>' + recetas.map(r => `<div class="card accent-purple"><h3 style="font-size:.95rem;">💊 ${r.medicamento}</h3><p style="font-size:.85rem;">${r.dosis} · ${r.frecuencia} · ${r.duracion}</p>${r.indicaciones ? `<p style="font-size:.8rem;color:var(--teal-700);">${r.indicaciones}</p>` : ''}</div>`).join('')
    : '';
}
