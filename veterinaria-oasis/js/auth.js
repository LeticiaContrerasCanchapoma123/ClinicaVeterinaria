/* ============================================================
   AUTH.JS — Realiza CU-01 (Registro), CU-02 (Iniciar sesión)
   y el enrutamiento de paneles por rol (equivalente de
   ControladorAuth + ServicioAutenticacion en la Vista).

   Nota: al ser la capa de Vista, los datos se simulan en
   localStorage siguiendo exactamente las entidades del
   Modelo Físico (Fig. 8) para que el front ya esté listo
   para conectarse a la API REST real (Node.js + Express).
   ============================================================ */

const DB_KEY = 'oasis_db_v1';
const SESSION_KEY = 'oasis_session';

/* ---------- Datos semilla (equivalentes a las tablas de la BD) ---------- */
function seedData() {
  const hoy = new Date();
  const iso = (d) => d.toISOString().slice(0, 16);
  const ayer = new Date(hoy); ayer.setDate(hoy.getDate() - 1); ayer.setHours(15, 0);
  const manana = new Date(hoy); manana.setDate(hoy.getDate() + 1); manana.setHours(10, 0);
  const hoyCita = new Date(hoy); hoyCita.setHours(9, 0);

  return {
    usuarios: [
      { id_usuario: 1, correo: 'cliente@oasis.pe', contrasena: 'oasis123', rol: 'CLIENTE', estado: true, fecha_registro: iso(ayer) },
      { id_usuario: 2, correo: 'recepcion@oasis.pe', contrasena: 'oasis123', rol: 'RECEPCIONISTA', estado: true, fecha_registro: iso(ayer) },
      { id_usuario: 3, correo: 'medico@oasis.pe', contrasena: 'oasis123', rol: 'MEDICO', estado: true, fecha_registro: iso(ayer) },
      { id_usuario: 4, correo: 'admin@oasis.pe', contrasena: 'oasis123', rol: 'ADMIN', estado: true, fecha_registro: iso(ayer) },
    ],
    clientes: [
      { id_cliente: 1, id_usuario: 1, dni: '73451298', nombre: 'Leticia', apellido: 'Contreras', telefono: '987654321', direccion: 'Villa El Salvador, Lima' },
    ],
    medicos: [
      { id_medico: 1, id_usuario: 3, nombre: 'Jean', apellido: 'Salazar', especialidad: 'Medicina General', nro_colegiatura: 'MV-1023' },
    ],
    mascotas: [
      { id_mascota: 1, id_cliente: 1, nombre: 'Firulais', especie: 'Perro', raza: 'Mestizo', fecha_nacimiento: '2022-03-10', peso: 14.5, alergias: '' },
      { id_mascota: 2, id_cliente: 1, nombre: 'Michi', especie: 'Gato', raza: 'Común europeo', fecha_nacimiento: '2021-07-01', peso: 4.2, alergias: 'Penicilina' },
    ],
    citas: [
      { id_cita: 1, id_mascota: 1, id_medico: 1, fecha_hora: iso(manana), motivo: 'Control de vacunas', estado: 'CONFIRMADA', canal: 'WEB' },
      { id_cita: 2, id_mascota: 2, id_medico: 1, fecha_hora: iso(hoyCita), motivo: 'Chequeo por alergia cutánea', estado: 'PENDIENTE', canal: 'WEB' },
      { id_cita: 3, id_mascota: 1, id_medico: 1, fecha_hora: iso(ayer), motivo: 'Consulta general', estado: 'COMPLETADA', canal: 'WEB' },
    ],
    historiales: [
      { id_historial: 1, id_cita: 3, peso_consulta: 14.2, temperatura: 38.5, frec_cardiaca: 90, diagnostico: 'Dermatitis leve', tratamiento: 'Baño medicado + antihistamínico', observaciones: 'Mejoría esperada en 5 días' },
    ],
    recetas: [
      { id_receta: 1, id_historial: 1, id_medico: 1, medicamento: 'Cetirizina', dosis: '5 mg', frecuencia: '1 vez al día', duracion: '5 días', indicaciones: 'Administrar junto con alimento', fecha: iso(ayer).slice(0, 10) },
    ],
    pagos: [
      { id_pago: 1, id_cita: 3, monto_total: 85.0, metodo_pago: 'TARJETA', estado: 'COMPLETADO', fecha_pago: iso(ayer), nro_comprobante: 'BV-0001' },
    ],
    _nextId: { usuario: 5, cliente: 2, mascota: 3, cita: 4, historial: 2, receta: 2, pago: 2 },
  };
}

function getDB() {
  let raw = localStorage.getItem(DB_KEY);
  if (!raw) { const seeded = seedData(); localStorage.setItem(DB_KEY, JSON.stringify(seeded)); return seeded; }
  return JSON.parse(raw);
}
function saveDB(db) { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
function nextId(db, entity) { return db._nextId[entity]++; }

/* ---------- Utilidades de UI compartidas ---------- */
function mostrarToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2600);
}
function cerrarModal() {
  document.getElementById('modalOverlay').classList.remove('active');
  document.getElementById('modalBox').innerHTML = '';
}
function abrirModal(html) {
  document.getElementById('modalBox').innerHTML = html;
  document.getElementById('modalOverlay').classList.add('active');
}

/* ---------- CU-02: Iniciar Sesión ---------- */
function mostrarTab(tab) {
  document.getElementById('tabLogin').classList.toggle('active', tab === 'login');
  document.getElementById('tabRegistro').classList.toggle('active', tab === 'registro');
  document.getElementById('formLogin').hidden = tab !== 'login';
  document.getElementById('formRegistro').hidden = tab !== 'registro';
  ocultarMensajes();
}
function ocultarMensajes() {
  document.getElementById('authError').hidden = true;
  document.getElementById('authSuccess').hidden = true;
}
function mostrarErrorAuth(msg) {
  const el = document.getElementById('authError');
  el.textContent = msg; el.hidden = false;
  document.getElementById('authSuccess').hidden = true;
}

let intentosFallidos = 0;

function iniciarSesion(e) {
  e.preventDefault();
  ocultarMensajes();
  const correo = document.getElementById('loginCorreo').value.trim().toLowerCase();
  const pass = document.getElementById('loginPass').value;
  const db = getDB();
  const usuario = db.usuarios.find(u => u.correo.toLowerCase() === correo);

  if (!usuario || usuario.contrasena !== pass) {
    intentosFallidos++;
    if (intentosFallidos >= 5) {
      mostrarErrorAuth('Cuenta bloqueada temporalmente tras 5 intentos fallidos. Contacta al Administrador del Sistema.');
    } else {
      mostrarErrorAuth(`Correo o contraseña incorrectos. Intento ${intentosFallidos}/5.`);
    }
    return false;
  }
  if (!usuario.estado) {
    mostrarErrorAuth('Esta cuenta se encuentra desactivada. Contacta al Administrador del Sistema.');
    return false;
  }
  intentosFallidos = 0;
  localStorage.setItem(SESSION_KEY, JSON.stringify({ id_usuario: usuario.id_usuario, rol: usuario.rol, correo: usuario.correo }));
  entrarAlPanel();
  return false;
}

/* ---------- CU-01: Registro de Cuenta de Cliente ---------- */
function registrarCliente(e) {
  e.preventDefault();
  ocultarMensajes();
  const db = getDB();
  const dni = document.getElementById('regDni').value.trim();
  const correo = document.getElementById('regCorreo').value.trim().toLowerCase();

  // Extensión CU-01: Validación de DNI duplicado / correo duplicado
  const correoExiste = db.usuarios.some(u => u.correo.toLowerCase() === correo);
  const dniExiste = db.clientes.some(c => c.dni === dni);
  if (correoExiste || dniExiste) {
    mostrarErrorAuth('Ya existe una cuenta registrada con ese correo o DNI. Prueba iniciar sesión o recuperar tu cuenta.');
    return false;
  }
  if (dni.length !== 8) {
    mostrarErrorAuth('El DNI debe tener 8 dígitos.');
    return false;
  }

  const idUsuario = nextId(db, 'usuario');
  db.usuarios.push({ id_usuario: idUsuario, correo, contrasena: document.getElementById('regPass').value, rol: 'CLIENTE', estado: true, fecha_registro: new Date().toISOString() });
  db.clientes.push({
    id_cliente: nextId(db, 'cliente'), id_usuario: idUsuario, dni,
    nombre: document.getElementById('regNombre').value.trim(),
    apellido: document.getElementById('regApellido').value.trim(),
    telefono: document.getElementById('regTelefono').value.trim(),
    direccion: '',
  });
  saveDB(db);

  const success = document.getElementById('authSuccess');
  success.textContent = 'Cuenta creada correctamente. Ya puedes iniciar sesión.';
  success.hidden = false;
  e.target.reset();
  mostrarTab('login');
  document.getElementById('authSuccess').hidden = false;
  return false;
}

function cerrarSesion() {
  localStorage.removeItem(SESSION_KEY);
  document.getElementById('appShell').classList.remove('active');
  document.getElementById('authShell').style.display = 'grid';
  document.getElementById('formLogin').reset();
}

/* ---------- Configuración de navegación por rol ---------- */
const NAV_CONFIG = {
  CLIENTE: [
    { view: 'cliente-inicio', label: 'Inicio', ico: '🏠' },
    { view: 'cliente-mascotas', label: 'Mis mascotas', ico: '🐾' },
    { view: 'cliente-citas', label: 'Agendar cita', ico: '📅' },
    { view: 'cliente-historial', label: 'Historial clínico', ico: '📋' },
    { view: 'cliente-pagos', label: 'Mis pagos', ico: '💳' },
  ],
  RECEPCIONISTA: [
    { view: 'recepcion-citas', label: 'Confirmar citas', ico: '✅' },
    { view: 'recepcion-llegada', label: 'Registrar llegada', ico: '🚪' },
    { view: 'recepcion-pagos', label: 'Gestionar pagos', ico: '💳' },
  ],
  MEDICO: [
    { view: 'medico-triaje', label: 'Registrar triaje', ico: '🩺' },
    { view: 'medico-historial', label: 'Historial clínico', ico: '📋' },
    { view: 'medico-receta', label: 'Generar receta', ico: '💊' },
  ],
  ADMIN: [
    { view: 'admin-usuarios', label: 'Usuarios y roles', ico: '🛡️' },
  ],
};
const ROLE_LABEL = { CLIENTE: 'Cliente', RECEPCIONISTA: 'Recepcionista', MEDICO: 'Médico Veterinario', ADMIN: 'Administrador del Sistema' };
const PANEL_TITLE = {
  'cliente-inicio': 'Bienvenida a tu panel', 'cliente-mascotas': 'Mis mascotas', 'cliente-citas': 'Agendar cita en línea',
  'cliente-historial': 'Historial clínico de tu mascota', 'cliente-pagos': 'Movimiento de pagos',
  'recepcion-citas': 'Citas por confirmar', 'recepcion-llegada': 'Control de llegada de pacientes', 'recepcion-pagos': 'Gestión de pagos y comprobantes',
  'medico-triaje': 'Triaje del paciente', 'medico-historial': 'Historial clínico', 'medico-receta': 'Emisión de receta digital',
  'admin-usuarios': 'Gestión de usuarios y roles',
};

function entrarAlPanel() {
  const session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
  if (!session) return;
  document.getElementById('authShell').style.display = 'none';
  document.getElementById('appShell').classList.add('active');
  document.getElementById('roleBadge').textContent = ROLE_LABEL[session.rol];
  document.getElementById('userChip').textContent = `${session.correo} · ${ROLE_LABEL[session.rol]}`;

  const nav = document.getElementById('navList');
  nav.innerHTML = '';
  NAV_CONFIG[session.rol].forEach((item, i) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.innerHTML = `<span class="ico">${item.ico}</span> ${item.label}`;
    btn.onclick = () => mostrarPanel(item.view, btn);
    if (i === 0) btn.classList.add('active');
    li.appendChild(btn);
    nav.appendChild(li);
  });
  mostrarPanel(NAV_CONFIG[session.rol][0].view);
}

function mostrarPanel(viewId, btnEl) {
  document.querySelectorAll('.panel-view').forEach(v => v.classList.remove('active'));
  const target = document.getElementById('view-' + viewId);
  if (target) target.classList.add('active');
  document.getElementById('panelEyebrow').textContent = viewId.split('-')[0] === 'cliente' ? 'Panel del cliente' : viewId.split('-')[0] === 'recepcion' ? 'Panel de recepción' : viewId.split('-')[0] === 'medico' ? 'Panel médico' : 'Panel de administración';
  document.getElementById('panelTitulo').textContent = PANEL_TITLE[viewId] || 'Panel';

  document.querySelectorAll('.nav-list button').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');

  // Renderiza el contenido correspondiente (definido en los otros módulos JS)
  const renderers = {
    'cliente-inicio': renderClienteInicio, 'cliente-mascotas': renderMascotas, 'cliente-citas': renderCitasCliente,
    'cliente-historial': renderHistorialClienteInit, 'cliente-pagos': renderPagosCliente,
    'recepcion-citas': renderCitasRecepcion, 'recepcion-llegada': renderLlegadas, 'recepcion-pagos': renderPagosRecepcion,
    'medico-triaje': renderTriajeInit, 'medico-historial': renderHistorialMedicoInit, 'medico-receta': renderRecetaInit,
    'admin-usuarios': renderUsuarios,
  };
  if (renderers[viewId]) renderers[viewId]();
}

/* ---------- Arranque ---------- */
window.addEventListener('DOMContentLoaded', () => {
  getDB(); // asegura datos semilla
  const session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
  if (session) entrarAlPanel();
});
