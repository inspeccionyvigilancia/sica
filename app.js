/**
 * ============================================================================
 * SEDCALDAS - Sistema Cese de Actividades (Frontend Quiosco)
 * Archivo: app.js
 * ============================================================================
 */

// REEMPLAZAR con la URL de implementación de Google Apps Script (termina en /exec)
const API_URL = 'https://script.google.com/macros/s/AKfycbxKgL0E_xDlTMoKzNNNrln6OhIct3FXsdhC5j7F4X8cdqn4cfbxmlcfbxoVRO9bLWd6/exec';

const STATE = {
  token: null,
  user: null,
  sheets: [],
  templateSheet: '01/01/2027',
  currentSheet: '',
  rawRows: [],
  filteredRows: [],
  charts: {
    reporteIE: null,
    docentes: null,
    estudiantes: null,
    municipios: null
  },
  crud: {
    table: '',      // 'usuarios' | 'instituciones'
    sheetName: '',
    headers: [],
    rows: [],
    filteredRows: [],
    editingRowNumber: null
  },
  rdocentes: {
    sheetName: 'R.Docentes',
    headers: [],
    rows: [],
    filteredRows: []
  },
  opDocentes: {
    headers: [],
    rows: []
  }
};

document.addEventListener('DOMContentLoaded', () => {
  bindEvents();
  restoreSession();
});

function bindEvents() {
  document.getElementById('loginForm').addEventListener('submit', onLoginSubmit);
  document.getElementById('btnShowReset').addEventListener('click', () => showAuthPanel('resetStep1Form'));
  document.querySelectorAll('.btnBackToLogin').forEach(btn => {
    btn.addEventListener('click', () => showAuthPanel('loginForm'));
  });
  document.getElementById('resetStep1Form').addEventListener('submit', onResetStep1Submit);
  document.getElementById('resetStep2Form').addEventListener('submit', onResetStep2Submit);

  document.getElementById('btnLogout').addEventListener('click', onLogout);
  document.getElementById('btnOpenChangePass').addEventListener('click', () => {
    document.getElementById('changePassForm').reset();
    document.getElementById('changePassModal').classList.remove('hidden');
  });
  document.getElementById('btnCloseChangePass').addEventListener('click', closeChangePassModal);
  document.getElementById('btnCancelChangePass').addEventListener('click', closeChangePassModal);
  document.getElementById('changePassForm').addEventListener('submit', onChangePasswordSubmit);

  document.getElementById('sheetSelector').addEventListener('change', (e) => loadSheetData(e.target.value));
  document.getElementById('btnRefreshData').addEventListener('click', () => {
    if (STATE.currentSheet) loadSheetData(STATE.currentSheet);
    else loadSheetsList();
  });
  document.getElementById('btnCreateSheet').addEventListener('click', onCreateSheet);

  // Operador: R.Docentes (solo agregar + consultar por fecha + exportar Excel)
  document.getElementById('btnOpenAddDocente').addEventListener('click', openDocenteModal);
  document.getElementById('btnCloseDocenteModal').addEventListener('click', closeDocenteModal);
  document.getElementById('btnCancelDocenteModal').addEventListener('click', closeDocenteModal);
  document.getElementById('docenteForm').addEventListener('submit', onDocenteFormSubmit);

  document.getElementById('btnOpenOperatorDocentesByDate').addEventListener('click', openOperatorDocentesDateModal);
  document.getElementById('btnCloseOperatorDateModal').addEventListener('click', closeOperatorDocentesDateModal);
  document.getElementById('btnCloseOperatorDateModalFooter').addEventListener('click', closeOperatorDocentesDateModal);
  document.getElementById('btnOperatorQueryDate').addEventListener('click', () => {
    loadOperatorDocentesByDate(document.getElementById('operatorQueryDateInput').value);
  });
  document.getElementById('btnOperatorQueryAllDates').addEventListener('click', () => {
    document.getElementById('operatorQueryDateInput').value = '';
    loadOperatorDocentesByDate('');
  });
  document.getElementById('btnExportOperatorDocentesExcel').addEventListener('click', exportOperatorDocentesToExcel);

  // Administrador: R.Docentes (filtros CODDANE/fecha/búsqueda y exportar RDocentes.xlsx)
  document.getElementById('btnOpenRDocentes').addEventListener('click', openRDocentesAdminModal);
  document.getElementById('btnCloseRDocentesModal').addEventListener('click', closeRDocentesAdminModal);
  document.getElementById('btnCloseRDocentesModalFooter').addEventListener('click', closeRDocentesAdminModal);
  document.getElementById('rdocentesCoddaneFilter').addEventListener('input', applyRDocentesFilterAndRender);
  document.getElementById('rdocentesDateFilter').addEventListener('change', applyRDocentesFilterAndRender);
  document.getElementById('rdocentesSearchInput').addEventListener('input', applyRDocentesFilterAndRender);
  document.getElementById('btnRDocentesClearFilters').addEventListener('click', () => {
    document.getElementById('rdocentesCoddaneFilter').value = '';
    document.getElementById('rdocentesDateFilter').value = '';
    document.getElementById('rdocentesSearchInput').value = '';
    applyRDocentesFilterAndRender();
  });
  document.getElementById('btnRDocentesRefresh').addEventListener('click', loadRDocentesRecords);
  document.getElementById('btnExportRDocentesExcel').addEventListener('click', exportRDocentesToExcel);

  // Botones Administrador: USUARIO e INSTITUCIONES
  document.getElementById('btnOpenUsuarios').addEventListener('click', () => openCrudModal('usuarios'));
  document.getElementById('btnOpenInstituciones').addEventListener('click', () => openCrudModal('instituciones'));
  document.getElementById('btnCloseCrudModal').addEventListener('click', closeCrudModal);
  document.getElementById('btnCloseCrudModalFooter').addEventListener('click', closeCrudModal);
  document.getElementById('crudSearchInput').addEventListener('input', applyCrudFilterAndRender);
  document.getElementById('btnCrudRefresh').addEventListener('click', () => loadCrudRecords(STATE.crud.table));
  document.getElementById('btnCrudNew').addEventListener('click', () => openCrudForm(null));
  document.getElementById('btnCrudCancelForm').addEventListener('click', hideCrudForm);
  document.getElementById('crudForm').addEventListener('submit', onCrudFormSubmit);

  document.getElementById('filterCoddane').addEventListener('input', applyFiltersAndRender);
  document.getElementById('filterMunicipio').addEventListener('change', applyFiltersAndRender);
  document.getElementById('filterInstitucion').addEventListener('input', applyFiltersAndRender);
  document.getElementById('btnClearFilters').addEventListener('click', () => {
    document.getElementById('filterCoddane').value = '';
    document.getElementById('filterMunicipio').value = '';
    document.getElementById('filterInstitucion').value = '';
    applyFiltersAndRender();
  });

  document.getElementById('btnSubmitOperator').addEventListener('click', onSubmitOperatorData);
  document.getElementById('btnExportExcel').addEventListener('click', exportToExcel);
}

async function apiCall(payload, loaderMsg = 'Procesando...') {
  if (!API_URL || API_URL.includes('PEGA_AQUI')) {
    throw new Error('Configure primero la constante API_URL en el archivo app.js.');
  }

  showLoader(loaderMsg);
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    if (!data.ok) {
      throw new Error(data.error || 'Ocurrió un error al procesar la solicitud.');
    }
    return data;
  } finally {
    hideLoader();
  }
}

function showAuthPanel(formId) {
  ['loginForm', 'resetStep1Form', 'resetStep2Form'].forEach(id => {
    document.getElementById(id).classList.toggle('hidden', id !== formId);
  });
}

async function onLoginSubmit(e) {
  e.preventDefault();
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value.trim();

  try {
    const res = await apiCall({ action: 'login', username, password }, 'Validando credenciales...');
    STATE.token = res.token;
    STATE.user = res.user;
    sessionStorage.setItem('sedcaldas_session', JSON.stringify({ token: res.token, user: res.user }));
    enterApp();
    showToast('Bienvenido(a), ' + res.user.username, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function restoreSession() {
  const saved = sessionStorage.getItem('sedcaldas_session');
  if (!saved) return;
  try {
    const parsed = JSON.parse(saved);
    if (parsed.token && parsed.user) {
      STATE.token = parsed.token;
      STATE.user = parsed.user;
      enterApp();
    }
  } catch (_) {
    sessionStorage.removeItem('sedcaldas_session');
  }
}

async function onLogout() {
  try {
    if (STATE.token) {
      await apiCall({ action: 'logout', token: STATE.token }, 'Cerrando sesión...');
    }
  } catch (_) {}
  closeCrudModal();
  closeDocenteModal();
  closeOperatorDocentesDateModal();
  closeRDocentesAdminModal();
  STATE.token = null;
  STATE.user = null;
  STATE.rawRows = [];
  STATE.filteredRows = [];
  STATE.currentSheet = '';
  sessionStorage.removeItem('sedcaldas_session');
  document.getElementById('appView').classList.add('hidden');
  document.getElementById('authView').classList.remove('hidden');
  document.getElementById('loginForm').reset();
  showAuthPanel('loginForm');
}

async function onResetStep1Submit(e) {
  e.preventDefault();
  const identifier = document.getElementById('resetIdentifier').value.trim();
  try {
    const res = await apiCall({ action: 'requestPasswordReset', identifier }, 'Enviando código al correo...');
    document.getElementById('resetUsernameHidden').value = res.username;
    document.getElementById('resetInfoText').textContent = res.message;
    document.getElementById('resetStep2Form').reset();
    showAuthPanel('resetStep2Form');
    showToast(res.message, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function onResetStep2Submit(e) {
  e.preventDefault();
  const username = document.getElementById('resetUsernameHidden').value;
  const code = document.getElementById('resetCode').value.trim();
  const newPassword = document.getElementById('resetNewPassword').value.trim();
  const confirmPassword = document.getElementById('resetConfirmPassword').value.trim();

  if (newPassword !== confirmPassword) {
    showToast('Las claves ingresadas no coinciden.', 'error');
    return;
  }

  try {
    const res = await apiCall({
      action: 'confirmPasswordReset',
      username,
      code,
      newPassword
    }, 'Actualizando clave...');
    showToast(res.message, 'success');
    showAuthPanel('loginForm');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function closeChangePassModal() {
  document.getElementById('changePassModal').classList.add('hidden');
}

async function onChangePasswordSubmit(e) {
  e.preventDefault();
  const currentPassword = document.getElementById('currentPassword').value.trim();
  const newPassword = document.getElementById('newPasswordModal').value.trim();
  const confirmPassword = document.getElementById('confirmPasswordModal').value.trim();

  if (newPassword !== confirmPassword) {
    showToast('La nueva clave y su confirmación no coinciden.', 'error');
    return;
  }

  try {
    const res = await apiCall({
      action: 'changePassword',
      token: STATE.token,
      currentPassword,
      newPassword
    }, 'Cambiando clave...');
    closeChangePassModal();
    showToast(res.message, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function enterApp() {
  closeCrudModal();
  closeDocenteModal();
  closeOperatorDocentesDateModal();
  closeRDocentesAdminModal();
  document.getElementById('authView').classList.add('hidden');
  document.getElementById('appView').classList.remove('hidden');

  const isAdmin = STATE.user.role === 'ADMINISTRADOR';

  document.getElementById('headerUserName').textContent = STATE.user.username;
  document.getElementById('headerUserRole').textContent = isAdmin
    ? 'ADMINISTRADOR · Solo Consulta y Gestión'
    : 'OPERADOR · CODDANE: ' + STATE.user.coddane;

  document.getElementById('operatorDocentesBox').classList.toggle('hidden', isAdmin);
  document.getElementById('adminCreateSheetBox').classList.toggle('hidden', !isAdmin);
  document.getElementById('adminManageBox').classList.toggle('hidden', !isAdmin);
  document.getElementById('adminFiltersBox').classList.toggle('hidden', !isAdmin);
  document.getElementById('chartReportCard').classList.toggle('hidden', !isAdmin);
  document.getElementById('chartMunicipiosCard').classList.toggle('hidden', !isAdmin);
  document.getElementById('kpiReportCard').classList.toggle('hidden', !isAdmin);

  await loadSheetsList();
}

/* ============================================================================
 * OPERADOR: REGISTRO DIRECTO Y CONSULTA POR FECHA EN R.DOCENTES
 * ============================================================================ */

function getTodayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function openDocenteModal() {
  if (!STATE.user || STATE.user.role !== 'OPERADOR') return;

  document.getElementById('docenteForm').reset();
  document.getElementById('docCoddane').value = STATE.user.coddane || '';
  document.getElementById('docFecha').value = getTodayIsoDate();
  document.getElementById('docMunicipio').value = STATE.user.municipio || '';
  document.getElementById('docInstitucion').value = STATE.user.institucion || '';
  document.getElementById('docenteModal').classList.remove('hidden');

  try {
    const res = await apiCall({
      action: 'getCoddaneLookup',
      token: STATE.token,
      coddane: STATE.user.coddane
    }, 'Autocompletando información por CODDANE...');

    if (res.data) {
      document.getElementById('docCoddane').value = res.data.coddane || STATE.user.coddane || '';
      if (res.data.municipio) document.getElementById('docMunicipio').value = res.data.municipio;
      if (res.data.institucion) document.getElementById('docInstitucion').value = res.data.institucion;
    }
  } catch (_) {}
}

function closeDocenteModal() {
  const modal = document.getElementById('docenteModal');
  if (modal) modal.classList.add('hidden');
}

async function onDocenteFormSubmit(e) {
  e.preventDefault();
  if (!STATE.user || STATE.user.role !== 'OPERADOR') return;

  const record = {
    coddane: document.getElementById('docCoddane').value.trim(),
    fecha: document.getElementById('docFecha').value,
    municipio: document.getElementById('docMunicipio').value.trim(),
    institucion: document.getElementById('docInstitucion').value.trim(),
    nombresApellidos: document.getElementById('docNombresApellidos').value.trim(),
    ccNo: document.getElementById('docCcNo').value.trim(),
    rector: document.getElementById('docRector').value.trim(),
    coord: document.getElementById('docCoord').value.trim(),
    orient: document.getElementById('docOrient').value.trim(),
    prees: document.getElementById('docPrees').value.trim(),
    prim: document.getElementById('docPrim').value.trim(),
    area: document.getElementById('docArea').value.trim(),
    laboroSi: document.getElementById('docLaboroSi').value.trim(),
    laboroNo: document.getElementById('docLaboroNo').value.trim(),
    horasLaboradas: document.getElementById('docHorasLaboradas').value,
    motivo: document.getElementById('docMotivo').value.trim()
  };

  if (!record.fecha || !record.nombresApellidos || !record.ccNo) {
    showToast('Complete FECHA, NOMBRES Y APELLIDOS DE DOCENTES y CC. No.', 'error');
    return;
  }

  if (!record.laboroSi && !record.laboroNo) {
    showToast('Diligencie SI o NO en LABORÓ.', 'error');
    return;
  }

  try {
    const res = await apiCall({
      action: 'addDocenteRecord',
      token: STATE.token,
      record
    }, 'Guardando registro en R.Docentes...');

    showToast(res.message || 'Registro agregado en R.Docentes.', 'success');

    ['docNombresApellidos', 'docCcNo', 'docRector', 'docCoord', 'docOrient', 'docPrees', 'docPrim', 'docArea', 'docLaboroSi', 'docLaboroNo', 'docHorasLaboradas', 'docMotivo']
      .forEach(id => { document.getElementById(id).value = ''; });
    document.getElementById('docNombresApellidos').focus();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function openOperatorDocentesDateModal() {
  if (!STATE.user || STATE.user.role !== 'OPERADOR') return;
  const today = getTodayIsoDate();
  document.getElementById('operatorQueryDateInput').value = today;
  document.getElementById('operatorDocentesDateModal').classList.remove('hidden');
  await loadOperatorDocentesByDate(today);
}

function closeOperatorDocentesDateModal() {
  const modal = document.getElementById('operatorDocentesDateModal');
  if (modal) modal.classList.add('hidden');
}

async function loadOperatorDocentesByDate(dateVal) {
  try {
    const res = await apiCall({
      action: 'getOperatorDocentesByDate',
      token: STATE.token,
      date: dateVal || ''
    }, 'Consultando registros por fecha...');

    STATE.opDocentes.headers = res.headers || [];
    STATE.opDocentes.rows = res.rows || [];
    renderOperatorDocentesDateTable();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderOperatorDocentesDateTable() {
  const thead = document.getElementById('operatorDateTableHead');
  const tbody = document.getElementById('operatorDateTableBody');
  const countText = document.getElementById('operatorDateCountText');
  const headers = STATE.opDocentes.headers;
  const rows = STATE.opDocentes.rows;

  countText.textContent = `${rows.length} registros`;

  thead.innerHTML = `<tr>${headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr>`;
  tbody.innerHTML = '';

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${Math.max(headers.length, 1)}" style="padding:20px;text-align:center;color:#6e7c7c;">No hay registros para la fecha seleccionada.</td></tr>`;
    return;
  }

  rows.forEach(row => {
    const tr = document.createElement('tr');
    tr.innerHTML = headers.map((_, idx) => `<td>${escapeHtml(row[idx] !== undefined ? row[idx] : '')}</td>`).join('');
    tbody.appendChild(tr);
  });
}

function exportOperatorDocentesToExcel() {
  if (typeof XLSX === 'undefined') {
    showToast('No se pudo cargar la librería de exportación a Excel.', 'error');
    return;
  }

  const headers = STATE.opDocentes.headers || [];
  const rows = STATE.opDocentes.rows || [];

  if (rows.length === 0) {
    showToast('No hay registros para exportar en la consulta actual.', 'info');
    return;
  }

  const dateFilter = document.getElementById('operatorQueryDateInput').value || 'TODAS';
  const sheetData = [
    ['SECRETARÍA DE EDUCACIÓN DE CALDAS - UNIDAD DE INSPECCIÓN Y VIGILANCIA'],
    [`REPORTE R.DOCENTES - OPERADOR CODDANE: ${STATE.user.coddane} - FECHA: ${dateFilter}`],
    [],
    headers,
    ...rows
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = headers.map(() => ({ wch: 22 }));
  XLSX.utils.book_append_sheet(wb, ws, 'R.Docentes');
  XLSX.writeFile(wb, 'RDocentes.xlsx');

  showToast('Archivo RDocentes.xlsx descargado correctamente.', 'success');
}

/* ============================================================================
 * ADMINISTRADOR: CONSULTA Y EXPORTACIÓN R.DOCENTES (RDocentes.xlsx)
 * ============================================================================ */

async function openRDocentesAdminModal() {
  if (!STATE.user || STATE.user.role !== 'ADMINISTRADOR') return;
  document.getElementById('rdocentesCoddaneFilter').value = '';
  document.getElementById('rdocentesDateFilter').value = '';
  document.getElementById('rdocentesSearchInput').value = '';
  document.getElementById('rdocentesAdminModal').classList.remove('hidden');
  await loadRDocentesRecords();
}

function closeRDocentesAdminModal() {
  const modal = document.getElementById('rdocentesAdminModal');
  if (modal) modal.classList.add('hidden');
}

async function loadRDocentesRecords() {
  try {
    const res = await apiCall({
      action: 'getDocentesRecords',
      token: STATE.token
    }, 'Cargando R.Docentes...');

    STATE.rdocentes.sheetName = res.sheetName || 'R.Docentes';
    STATE.rdocentes.headers = res.headers || [];
    STATE.rdocentes.rows = res.rows || [];
    applyRDocentesFilterAndRender();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function normalizeDateIso(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const dt = new Date(s);
  if (!isNaN(dt.getTime())) {
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }
  return s;
}

function findDocentesColumnIndexes(headers) {
  const norm = headers.map(h => normalizeClientText(h));
  const idxCoddane = norm.findIndex(h => h.includes('coddane') || h.includes('dane'));
  const idxFecha = norm.findIndex(h => h === 'fecha' || h.includes('fecha'));
  return { idxCoddane, idxFecha };
}

function applyRDocentesFilterAndRender() {
  const qDane = normalizeClientText(document.getElementById('rdocentesCoddaneFilter').value);
  const qDate = normalizeDateIso(document.getElementById('rdocentesDateFilter').value);
  const qText = normalizeClientText(document.getElementById('rdocentesSearchInput').value);

  const { idxCoddane, idxFecha } = findDocentesColumnIndexes(STATE.rdocentes.headers || []);

  STATE.rdocentes.filteredRows = (STATE.rdocentes.rows || []).filter(row => {
    const matchDane = !qDane || (
      idxCoddane !== -1
        ? normalizeClientText(row[idxCoddane]).includes(qDane)
        : row.some(val => normalizeClientText(val).includes(qDane))
    );

    const matchDate = !qDate || (
      idxFecha !== -1
        ? normalizeDateIso(row[idxFecha]) === qDate
        : row.some(val => normalizeDateIso(val) === qDate)
    );

    const matchText = !qText || row.some(val => normalizeClientText(val).includes(qText));

    return matchDane && matchDate && matchText;
  });

  renderRDocentesTable();
}

function renderRDocentesTable() {
  const thead = document.getElementById('rdocentesTableHead');
  const tbody = document.getElementById('rdocentesTableBody');
  const countText = document.getElementById('rdocentesCountText');
  const headers = STATE.rdocentes.headers;
  const rows = STATE.rdocentes.filteredRows;

  countText.textContent = `${rows.length} de ${STATE.rdocentes.rows.length} registros`;

  thead.innerHTML = `
    <tr>
      ${headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}
    </tr>
  `;

  tbody.innerHTML = '';

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${Math.max(headers.length, 1)}" style="padding:20px;text-align:center;color:#6e7c7c;">No se encontraron registros en R.Docentes.</td></tr>`;
    return;
  }

  rows.forEach(row => {
    const tr = document.createElement('tr');
    tr.innerHTML = headers.map((_, idx) => {
      const val = row[idx] !== undefined ? row[idx] : '';
      return `<td>${escapeHtml(val)}</td>`;
    }).join('');
    tbody.appendChild(tr);
  });
}

function exportRDocentesToExcel() {
  if (typeof XLSX === 'undefined') {
    showToast('No se pudo cargar la librería de exportación a Excel.', 'error');
    return;
  }

  const headers = STATE.rdocentes.headers;
  const rows = STATE.rdocentes.filteredRows;

  if (!rows || rows.length === 0) {
    showToast('No hay registros en R.Docentes para exportar.', 'info');
    return;
  }

  const sheetData = [
    ['SECRETARÍA DE EDUCACIÓN DE CALDAS - UNIDAD DE INSPECCIÓN Y VIGILANCIA'],
    ['REPORTE R.DOCENTES - CESE DE ACTIVIDADES'],
    [],
    headers,
    ...rows
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = headers.map(() => ({ wch: 22 }));
  XLSX.utils.book_append_sheet(wb, ws, 'R.Docentes');
  XLSX.writeFile(wb, 'RDocentes.xlsx');

  showToast('Archivo RDocentes.xlsx descargado correctamente.', 'success');
}

/* ============================================================================
 * PESTAÑAS Y MATRIZ DE TABULACIÓN
 * ============================================================================ */

async function loadSheetsList(selectSheetName = null) {
  try {
    const res = await apiCall({ action: 'getSheets', token: STATE.token }, 'Cargando pestañas...');
    const isAdmin = STATE.user.role === 'ADMINISTRADOR';
    STATE.templateSheet = res.templateSheet || '01/01/2027';

    // Filtro preventivo en cliente: ocultar Usuarios, Instituciones, R.Docentes y (para operadores) 01/01/2027
    STATE.sheets = (res.sheets || []).filter(name => {
      const norm = normalizeClientText(name);
      if (norm === 'instituciones' || norm === 'usuarios' || norm === 'r.docentes') return false;
      if (!isAdmin && norm === '01/01/2027') return false;
      return true;
    });

    const selector = document.getElementById('sheetSelector');
    selector.innerHTML = '';

    if (STATE.sheets.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Sin pestañas disponibles';
      selector.appendChild(opt);
      STATE.currentSheet = '';
      STATE.rawRows = [];
      STATE.filteredRows = [];
      renderTable();
      updateDashboardRealtime();
      if (!isAdmin) {
        const banner = document.getElementById('operatorStatusBanner');
        banner.classList.remove('hidden');
        banner.className = 'status-banner status-locked';
        banner.textContent = 'Aún no hay pestañas de reporte habilitadas por el administrador.';
      }
      return;
    }

    STATE.sheets.forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = (isAdmin && name === STATE.templateSheet) ? name + ' (Plantilla)' : name;
      selector.appendChild(opt);
    });

    const target = (selectSheetName && STATE.sheets.includes(selectSheetName))
      ? selectSheetName
      : STATE.sheets[0];
    selector.value = target;
    await loadSheetData(target);
  } catch (err) {
    showToast(err.message, 'error');
    if (err.message.toLowerCase().includes('sesión')) {
      onLogout();
    }
  }
}

async function onCreateSheet() {
  const input = document.getElementById('newSheetNameInput');
  const newSheetName = input.value.trim();

  if (!newSheetName) {
    showToast('Ingrese el nombre de la nueva pestaña (ejemplo: 22/12/2026).', 'error');
    return;
  }

  try {
    const res = await apiCall({
      action: 'createSheet',
      token: STATE.token,
      newSheetName
    }, 'Creando pestaña desde plantilla 01/01/2027...');

    input.value = '';
    showToast(res.message, 'success');
    await loadSheetsList(res.sheetName);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadSheetData(sheetName) {
  if (!sheetName) return;
  STATE.currentSheet = sheetName;

  try {
    const res = await apiCall({
      action: 'getSheetData',
      token: STATE.token,
      sheetName
    }, 'Consultando datos de ' + sheetName + '...');

    STATE.rawRows = res.rows || [];
    populateMunicipioFilter(STATE.rawRows);
    applyFiltersAndRender();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function populateMunicipioFilter(rows) {
  const select = document.getElementById('filterMunicipio');
  const prev = select.value;
  const municipios = [...new Set(rows.map(r => r.municipio).filter(Boolean))].sort();

  select.innerHTML = '<option value="">Todos los municipios</option>';
  municipios.forEach(m => {
    const opt = document.createElement('option');
    opt.value = m;
    opt.textContent = m;
    select.appendChild(opt);
  });
  if (municipios.includes(prev)) select.value = prev;
}

function applyFiltersAndRender() {
  const isAdmin = STATE.user.role === 'ADMINISTRADOR';

  if (isAdmin) {
    const qDane = document.getElementById('filterCoddane').value.trim().toLowerCase();
    const qMuni = document.getElementById('filterMunicipio').value.trim().toLowerCase();
    const qInst = document.getElementById('filterInstitucion').value.trim().toLowerCase();

    STATE.filteredRows = STATE.rawRows.filter(r => {
      const okDane = !qDane || r.coddane.toLowerCase().includes(qDane);
      const okMuni = !qMuni || r.municipio.toLowerCase() === qMuni;
      const okInst = !qInst || r.institucion.toLowerCase().includes(qInst);
      return okDane && okMuni && okInst;
    });
  } else {
    STATE.filteredRows = STATE.rawRows.slice();
  }

  renderTable();
  updateDashboardRealtime();
}

function renderTable() {
  const isAdmin = STATE.user.role === 'ADMINISTRADOR';
  const thead = document.getElementById('tableHead');
  const tbody = document.getElementById('tableBody');
  const tfoot = document.getElementById('tableFoot');
  const statusBanner = document.getElementById('operatorStatusBanner');
  const submitBox = document.getElementById('operatorSubmitBox');

  document.getElementById('tableTitle').textContent = STATE.currentSheet
    ? 'Matriz de Tabulación — Pestaña: ' + STATE.currentSheet
    : 'Matriz de Tabulación';
  document.getElementById('tableSubtitle').textContent = isAdmin
    ? 'Vista de solo consulta. Mostrando ' + STATE.filteredRows.length + ' de ' + STATE.rawRows.length + ' instituciones.'
    : 'Institución asociada al CODDANE ' + STATE.user.coddane + '. Diligencie únicamente las columnas resaltadas.';

  thead.innerHTML = `
    <tr>
      <th>N°</th>
      <th>CODDANE</th>
      <th>Municipio</th>
      <th>Institución Educativa</th>
      ${isAdmin ? '<th>SI (Col E)</th><th>NO (Col F)</th>' : ''}
      <th class="col-editable-hdr">Total Docentes y Directivos Docentes</th>
      <th class="col-editable-hdr">Docentes que SÍ Cumplieron Jornada Lab.</th>
      <th class="col-formula-hdr">Docentes que NO Cumplieron (Fórmula)</th>
      <th class="col-formula-hdr">% Cumplimiento Jornada Laboral (Fórmula)</th>
      <th class="col-editable-hdr">Total de Estudiantes</th>
      <th class="col-editable-hdr">Estudiantes que SÍ Cumplieron Jornada Acad.</th>
      <th class="col-formula-hdr">Estudiantes que NO Cumplieron (Fórmula)</th>
      <th class="col-formula-hdr">% Cumplimiento Jornada Académica (Fórmula)</th>
    </tr>
  `;

  tbody.innerHTML = '';

  if (STATE.filteredRows.length === 0) {
    const colSpan = isAdmin ? 14 : 12;
    tbody.innerHTML = `<tr><td colspan="${colSpan}" style="padding:24px;color:#6e7c7c;">No se encontraron registros para mostrar.</td></tr>`;
    tfoot.innerHTML = '';
    statusBanner.classList.add('hidden');
    submitBox.classList.add('hidden');
    return;
  }

  const allSubmitted = !isAdmin && STATE.filteredRows.every(r => r.submitted);

  if (!isAdmin) {
    statusBanner.classList.remove('hidden');
    if (allSubmitted) {
      statusBanner.className = 'status-banner status-locked';
      statusBanner.textContent = 'Reporte enviado y bloqueado: ya diligenció la pestaña "' + STATE.currentSheet + '" para su CODDANE (' + STATE.user.coddane + '). Solo está habilitada la consulta.';
      submitBox.classList.add('hidden');
    } else {
      statusBanner.className = 'status-banner status-editable';
      statusBanner.textContent = 'Formulario habilitado: diligencie las 4 columnas permitidas. Los campos calculados y los gráficos se actualizarán automáticamente en tiempo real. Al enviar, la información quedará bloqueada.';
      submitBox.classList.remove('hidden');
    }
  } else {
    statusBanner.classList.add('hidden');
    submitBox.classList.add('hidden');
  }

  STATE.filteredRows.forEach((row, idx) => {
    const calc = computeRowFormulas(row);
    const canEdit = !isAdmin && !row.submitted;
    const tr = document.createElement('tr');
    tr.dataset.index = idx;

    tr.innerHTML = `
      <td>${escapeHtml(row.nro)}</td>
      <td><strong>${escapeHtml(row.coddane)}</strong></td>
      <td class="text-left">${escapeHtml(row.municipio)}</td>
      <td class="text-left">${escapeHtml(row.institucion)}</td>
      ${isAdmin ? `
        <td>${row.si === 'X' ? '<span class="badge-x badge-si">X</span>' : ''}</td>
        <td>${row.no === 'X' ? '<span class="badge-x badge-no">X</span>' : ''}</td>
      ` : ''}
      <td class="${canEdit ? 'cell-editable' : ''}">
        ${canEdit
          ? `<input type="number" min="0" step="1" class="cell-input" data-field="totalDocentes" value="${valueOrEmpty(row.totalDocentes)}" />`
          : formatInt(row.totalDocentes)}
      </td>
      <td class="${canEdit ? 'cell-editable' : ''}">
        ${canEdit
          ? `<input type="number" min="0" step="1" class="cell-input" data-field="docentesSi" value="${valueOrEmpty(row.docentesSi)}" />`
          : formatInt(row.docentesSi)}
      </td>
      <td class="cell-formula" data-calc="docentesNo">${formatInt(calc.docentesNo)}</td>
      <td class="cell-formula" data-calc="pctDocentes">${formatPct(calc.pctDocentes)}</td>
      <td class="${canEdit ? 'cell-editable' : ''}">
        ${canEdit
          ? `<input type="number" min="0" step="1" class="cell-input" data-field="totalEstudiantes" value="${valueOrEmpty(row.totalEstudiantes)}" />`
          : formatInt(row.totalEstudiantes)}
      </td>
      <td class="${canEdit ? 'cell-editable' : ''}">
        ${canEdit
          ? `<input type="number" min="0" step="1" class="cell-input" data-field="estudiantesSi" value="${valueOrEmpty(row.estudiantesSi)}" />`
          : formatInt(row.estudiantesSi)}
      </td>
      <td class="cell-formula" data-calc="estudiantesNo">${formatInt(calc.estudiantesNo)}</td>
      <td class="cell-formula" data-calc="pctEstudiantes">${formatPct(calc.pctEstudiantes)}</td>
    `;

    if (canEdit) {
      tr.querySelectorAll('.cell-input').forEach(inp => {
        inp.addEventListener('input', () => {
          const field = inp.dataset.field;
          const val = inp.value === '' ? null : parseInt(inp.value, 10);
          row[field] = (val === null || isNaN(val)) ? null : Math.max(0, val);

          const updated = computeRowFormulas(row);
          tr.querySelector('[data-calc="docentesNo"]').textContent = formatInt(updated.docentesNo);
          tr.querySelector('[data-calc="pctDocentes"]').textContent = formatPct(updated.pctDocentes);
          tr.querySelector('[data-calc="estudiantesNo"]').textContent = formatInt(updated.estudiantesNo);
          tr.querySelector('[data-calc="pctEstudiantes"]').textContent = formatPct(updated.pctEstudiantes);

          renderTotalsFooter();
          updateDashboardRealtime();
        });
      });
    }

    tbody.appendChild(tr);
  });

  renderTotalsFooter();
}

function computeRowFormulas(row) {
  const tDoc = row.totalDocentes;
  const sDoc = row.docentesSi;
  const tEst = row.totalEstudiantes;
  const sEst = row.estudiantesSi;

  const docentesNo = (tDoc !== null && sDoc !== null) ? (tDoc - sDoc) : null;
  const pctDocentes = (tDoc !== null && tDoc > 0 && sDoc !== null) ? (sDoc / tDoc) : null;

  const estudiantesNo = (tEst !== null && sEst !== null) ? (tEst - sEst) : null;
  const pctEstudiantes = (tEst !== null && tEst > 0 && sEst !== null) ? (sEst / tEst) : null;

  return { docentesNo, pctDocentes, estudiantesNo, pctEstudiantes };
}

function renderTotalsFooter() {
  const isAdmin = STATE.user.role === 'ADMINISTRADOR';
  const tfoot = document.getElementById('tableFoot');
  const totals = computeAggregates(STATE.filteredRows);

  const labelColspan = isAdmin ? 6 : 4;
  tfoot.innerHTML = `
    <tr>
      <td colspan="${labelColspan}" style="text-align:right;">TOTAL CONSOLIDADO</td>
      <td>${formatInt(totals.totalDocentes)}</td>
      <td>${formatInt(totals.docentesSi)}</td>
      <td>${formatInt(totals.docentesNo)}</td>
      <td>${formatPct(totals.pctDocentes)}</td>
      <td>${formatInt(totals.totalEstudiantes)}</td>
      <td>${formatInt(totals.estudiantesSi)}</td>
      <td>${formatInt(totals.estudiantesNo)}</td>
      <td>${formatPct(totals.pctEstudiantes)}</td>
    </tr>
  `;
}

/* ============================================================================
 * CRUD ADMINISTRADOR: USUARIOS E INSTITUCIONES
 * ============================================================================ */

async function openCrudModal(tableKey) {
  if (!STATE.user || STATE.user.role !== 'ADMINISTRADOR') return;

  STATE.crud.table = tableKey;
  STATE.crud.editingRowNumber = null;
  document.getElementById('crudSearchInput').value = '';
  hideCrudForm();

  const isUsers = tableKey === 'usuarios';
  document.getElementById('crudModalTitle').textContent = isUsers ? 'Gestión de Usuarios' : 'Gestión de Instituciones';
  document.getElementById('crudModalSubtitle').textContent = isUsers
    ? 'Consulte, cree, modifique o elimine registros de la pestaña Usuarios.'
    : 'Consulte, cree, modifique o elimine registros de la pestaña Instituciones.';

  document.getElementById('crudModal').classList.remove('hidden');
  await loadCrudRecords(tableKey);
}

function closeCrudModal() {
  const modal = document.getElementById('crudModal');
  if (modal) modal.classList.add('hidden');
  hideCrudForm();
}

async function loadCrudRecords(tableKey) {
  if (!tableKey) return;
  try {
    const label = tableKey === 'usuarios' ? 'Usuarios' : 'Instituciones';
    const res = await apiCall({
      action: 'getCrudRecords',
      token: STATE.token,
      table: tableKey
    }, 'Cargando pestaña ' + label + '...');

    STATE.crud.sheetName = res.sheetName || label;
    STATE.crud.headers = res.headers || [];
    STATE.crud.rows = res.rows || [];
    applyCrudFilterAndRender();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function applyCrudFilterAndRender() {
  const q = normalizeClientText(document.getElementById('crudSearchInput').value);

  if (!q) {
    STATE.crud.filteredRows = STATE.crud.rows.slice();
  } else {
    STATE.crud.filteredRows = STATE.crud.rows.filter(r =>
      r.values.some(val => normalizeClientText(val).includes(q))
    );
  }

  renderCrudTable();
}

function renderCrudTable() {
  const thead = document.getElementById('crudTableHead');
  const tbody = document.getElementById('crudTableBody');
  const countText = document.getElementById('crudCountText');
  const headers = STATE.crud.headers;
  const rows = STATE.crud.filteredRows;

  countText.textContent = `${rows.length} de ${STATE.crud.rows.length} registros`;

  thead.innerHTML = `
    <tr>
      ${headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}
      <th style="text-align:center;">Acciones</th>
    </tr>
  `;

  tbody.innerHTML = '';

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${headers.length + 1}" style="padding:20px;text-align:center;color:#6e7c7c;">No se encontraron registros.</td></tr>`;
    return;
  }

  rows.forEach(rowObj => {
    const tr = document.createElement('tr');
    const cellsHtml = headers.map((_, idx) => {
      const val = rowObj.values[idx] !== undefined ? rowObj.values[idx] : '';
      return `<td>${escapeHtml(val)}</td>`;
    }).join('');

    tr.innerHTML = `
      ${cellsHtml}
      <td class="crud-actions-cell">
        <div class="crud-actions-group">
          <button type="button" class="btn btn-primary btn-xs btn-crud-edit">Editar</button>
          <button type="button" class="btn btn-danger btn-xs btn-crud-delete">Eliminar</button>
        </div>
      </td>
    `;

    tr.querySelector('.btn-crud-edit').addEventListener('click', () => openCrudForm(rowObj));
    tr.querySelector('.btn-crud-delete').addEventListener('click', () => onCrudDelete(rowObj));

    tbody.appendChild(tr);
  });
}

function openCrudForm(rowObj) {
  const panel = document.getElementById('crudFormPanel');
  const title = document.getElementById('crudFormTitle');
  const fieldsContainer = document.getElementById('crudFormFields');
  const saveBtn = document.getElementById('btnCrudSave');

  STATE.crud.editingRowNumber = rowObj ? rowObj.rowNumber : null;
  title.textContent = rowObj
    ? 'Modificar Registro (Fila ' + rowObj.rowNumber + ') — ' + STATE.crud.sheetName
    : 'Nuevo Registro — ' + STATE.crud.sheetName;
  saveBtn.textContent = rowObj ? 'Guardar Cambios' : 'Crear Registro';

  fieldsContainer.innerHTML = '';

  STATE.crud.headers.forEach((headerName, idx) => {
    const currentVal = rowObj && rowObj.values[idx] !== undefined ? String(rowObj.values[idx]) : '';
    const norm = normalizeClientText(headerName);

    const group = document.createElement('div');
    group.className = 'form-group';
    group.style.marginBottom = '0';

    const label = document.createElement('label');
    const inputId = 'crudField_' + idx;
    label.setAttribute('for', inputId);
    label.textContent = headerName;
    group.appendChild(label);

    const isRequired =
      (STATE.crud.table === 'usuarios' && /(nombre usuario|usuario|username|clave|contrasena|password)/.test(norm)) ||
      (STATE.crud.table === 'instituciones' && /(coddane|codigo dane|cod dane|doddane|dane|institucion)/.test(norm));

    if (STATE.crud.table === 'usuarios' && /(^rol$|^perfil$|^tipo$)/.test(norm)) {
      const sel = document.createElement('select');
      sel.id = inputId;
      sel.dataset.index = idx;
      const options = ['OPERADOR', 'ADMINISTRADOR'];
      if (currentVal && !options.includes(currentVal.toUpperCase())) {
        options.push(currentVal);
      }
      options.forEach(optVal => {
        const opt = document.createElement('option');
        opt.value = optVal;
        opt.textContent = optVal;
        if (currentVal.toUpperCase() === optVal.toUpperCase()) opt.selected = true;
        sel.appendChild(opt);
      });
      group.appendChild(sel);
    } else {
      const inp = document.createElement('input');
      inp.id = inputId;
      inp.dataset.index = idx;
      inp.type = /(correo|email|e-mail)/.test(norm) ? 'email' : 'text';
      inp.value = currentVal;
      inp.placeholder = 'Ingrese ' + headerName;
      if (isRequired) inp.required = true;
      group.appendChild(inp);
    }

    fieldsContainer.appendChild(group);
  });

  panel.classList.remove('hidden');
  panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

  const firstInput = fieldsContainer.querySelector('input, select');
  if (firstInput) firstInput.focus();
}

function hideCrudForm() {
  STATE.crud.editingRowNumber = null;
  const panel = document.getElementById('crudFormPanel');
  if (panel) panel.classList.add('hidden');
  const fieldsContainer = document.getElementById('crudFormFields');
  if (fieldsContainer) fieldsContainer.innerHTML = '';
}

async function onCrudFormSubmit(e) {
  e.preventDefault();
  const inputs = Array.from(document.querySelectorAll('#crudFormFields input, #crudFormFields select'));
  const values = inputs.map(el => el.value.trim());
  const isEdit = STATE.crud.editingRowNumber !== null;

  try {
    const payload = {
      action: isEdit ? 'updateCrudRecord' : 'createCrudRecord',
      token: STATE.token,
      table: STATE.crud.table,
      values: values
    };
    if (isEdit) {
      payload.rowNumber = STATE.crud.editingRowNumber;
    }

    const res = await apiCall(
      payload,
      isEdit ? 'Actualizando registro...' : 'Creando registro...'
    );

    STATE.crud.headers = res.headers || STATE.crud.headers;
    STATE.crud.rows = res.rows || [];
    hideCrudForm();
    applyCrudFilterAndRender();
    showToast(res.message || 'Operación completada.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function onCrudDelete(rowObj) {
  const preview = rowObj.values
    .filter(v => String(v || '').trim() !== '')
    .slice(0, 3)
    .join(' · ');

  const confirmed = window.confirm(
    '¿Confirma que desea eliminar este registro de "' + STATE.crud.sheetName + '"?\n\n' +
    (preview || 'Fila ' + rowObj.rowNumber) + '\n\n' +
    'Esta acción eliminará la fila permanentemente de la hoja de cálculo.'
  );
  if (!confirmed) return;

  try {
    const res = await apiCall({
      action: 'deleteCrudRecord',
      token: STATE.token,
      table: STATE.crud.table,
      rowNumber: rowObj.rowNumber
    }, 'Eliminando registro...');

    if (STATE.crud.editingRowNumber === rowObj.rowNumber) {
      hideCrudForm();
    }

    STATE.crud.headers = res.headers || STATE.crud.headers;
    STATE.crud.rows = res.rows || [];
    applyCrudFilterAndRender();
    showToast(res.message || 'Registro eliminado.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ============================================================================
 * EXPORTACIÓN A EXCEL (Reporte.xlsx)
 * ============================================================================ */

function exportToExcel() {
  if (typeof XLSX === 'undefined') {
    showToast('No se pudo cargar la librería de exportación a Excel. Verifique su conexión a internet.', 'error');
    return;
  }

  if (!STATE.filteredRows || STATE.filteredRows.length === 0) {
    showToast('No hay registros en la consulta actual para exportar.', 'info');
    return;
  }

  const isAdmin = STATE.user.role === 'ADMINISTRADOR';
  const totals = computeAggregates(STATE.filteredRows);

  const headers = [
    'N°',
    'CODDANE',
    'Municipio',
    'Institución Educativa'
  ];

  if (isAdmin) {
    headers.push('SI', 'NO');
  }

  headers.push(
    'Total Docentes y Directivos Docentes',
    'Docentes que SÍ Cumplieron Jornada Lab.',
    'Docentes que NO Cumplieron Jornada Lab.',
    '% Cumplimiento Jornada Laboral',
    'Total de Estudiantes',
    'Estudiantes que SÍ Cumplieron Jornada Acad.',
    'Estudiantes que NO Cumplieron Jornada Acad.',
    '% Cumplimiento Jornada Académica'
  );

  const dataRows = STATE.filteredRows.map(r => {
    const calc = computeRowFormulas(r);
    const rowArr = [r.nro, r.coddane, r.municipio, r.institucion];

    if (isAdmin) {
      rowArr.push(r.si || '', r.no || '');
    }

    rowArr.push(
      r.totalDocentes !== null ? r.totalDocentes : '',
      r.docentesSi !== null ? r.docentesSi : '',
      calc.docentesNo !== null ? calc.docentesNo : '',
      calc.pctDocentes !== null ? Number((calc.pctDocentes * 100).toFixed(1)) + '%' : '',
      r.totalEstudiantes !== null ? r.totalEstudiantes : '',
      r.estudiantesSi !== null ? r.estudiantesSi : '',
      calc.estudiantesNo !== null ? calc.estudiantesNo : '',
      calc.pctEstudiantes !== null ? Number((calc.pctEstudiantes * 100).toFixed(1)) + '%' : ''
    );
    return rowArr;
  });

  const totalRow = ['TOTAL CONSOLIDADO', '', '', ''];
  if (isAdmin) totalRow.push('', '');
  totalRow.push(
    totals.totalDocentes,
    totals.docentesSi,
    totals.docentesNo,
    Number((totals.pctDocentes * 100).toFixed(1)) + '%',
    totals.totalEstudiantes,
    totals.estudiantesSi,
    totals.estudiantesNo,
    Number((totals.pctEstudiantes * 100).toFixed(1)) + '%'
  );

  const sheetData = [
    ['SECRETARÍA DE EDUCACIÓN DE CALDAS - UNIDAD DE INSPECCIÓN Y VIGILANCIA'],
    ['REPORTE CESE DE ACTIVIDADES - PESTAÑA: ' + STATE.currentSheet],
    [],
    headers,
    ...dataRows,
    totalRow
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sheetData);

  ws['!cols'] = headers.map((h, i) => {
    if (i === 3) return { wch: 42 };
    if (i === 2) return { wch: 20 };
    if (i === 1) return { wch: 16 };
    return { wch: 18 };
  });

  const safeSheetName = (STATE.currentSheet || 'Reporte').replace(/[\[\]\*\?\/\\:]/g, '-').slice(0, 31);
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
  XLSX.writeFile(wb, 'Reporte.xlsx');

  showToast('Archivo Reporte.xlsx generado y descargado correctamente.', 'success');
}

async function onSubmitOperatorData() {
  const pending = STATE.filteredRows.filter(r => !r.submitted);
  if (pending.length === 0) {
    showToast('No hay registros pendientes por enviar.', 'info');
    return;
  }

  for (const r of pending) {
    if ([r.totalDocentes, r.docentesSi, r.totalEstudiantes, r.estudiantesSi].some(v => v === null || isNaN(v))) {
      showToast('Complete los 4 campos numéricos obligatorios antes de enviar.', 'error');
      return;
    }
    if (r.docentesSi > r.totalDocentes) {
      showToast('Error en ' + r.institucion + ': Docentes que SÍ cumplieron no puede superar el Total de Docentes.', 'error');
      return;
    }
    if (r.estudiantesSi > r.totalEstudiantes) {
      showToast('Error en ' + r.institucion + ': Estudiantes que SÍ cumplieron no puede superar el Total de Estudiantes.', 'error');
      return;
    }
  }

  const confirmed = window.confirm(
    '¿Confirma el envío de la información para la pestaña "' + STATE.currentSheet + '"?\n\n' +
    'Una vez enviada, ya NO podrá modificarla; solo quedará disponible para consulta.'
  );
  if (!confirmed) return;

  try {
    const entries = pending.map(r => ({
      rowNumber: r.rowNumber,
      totalDocentes: r.totalDocentes,
      docentesSi: r.docentesSi,
      totalEstudiantes: r.totalEstudiantes,
      estudiantesSi: r.estudiantesSi
    }));

    const res = await apiCall({
      action: 'submitOperatorData',
      token: STATE.token,
      sheetName: STATE.currentSheet,
      entries
    }, 'Guardando información y recalculando fórmulas...');

    STATE.rawRows = res.rows || [];
    applyFiltersAndRender();
    showToast(res.message || 'Información enviada exitosamente.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function computeAggregates(rows) {
  let ieSi = 0, ieNo = 0;
  let totalDocentes = 0, docentesSi = 0, docentesNo = 0;
  let totalEstudiantes = 0, estudiantesSi = 0, estudiantesNo = 0;

  rows.forEach(r => {
    const calc = computeRowFormulas(r);
    if (r.si === 'X' || r.submitted) ieSi++;
    else ieNo++;

    if (r.totalDocentes !== null) totalDocentes += r.totalDocentes;
    if (r.docentesSi !== null) docentesSi += r.docentesSi;
    if (calc.docentesNo !== null) docentesNo += calc.docentesNo;

    if (r.totalEstudiantes !== null) totalEstudiantes += r.totalEstudiantes;
    if (r.estudiantesSi !== null) estudiantesSi += r.estudiantesSi;
    if (calc.estudiantesNo !== null) estudiantesNo += calc.estudiantesNo;
  });

  const totalIE = ieSi + ieNo;
  return {
    ieSi,
    ieNo,
    totalIE,
    pctReporte: totalIE > 0 ? ieSi / totalIE : 0,
    totalDocentes,
    docentesSi,
    docentesNo,
    pctDocentes: totalDocentes > 0 ? docentesSi / totalDocentes : 0,
    totalEstudiantes,
    estudiantesSi,
    estudiantesNo,
    pctEstudiantes: totalEstudiantes > 0 ? estudiantesSi / totalEstudiantes : 0
  };
}

function updateDashboardRealtime() {
  const agg = computeAggregates(STATE.filteredRows);
  const isAdmin = STATE.user && STATE.user.role === 'ADMINISTRADOR';

  document.getElementById('kpi1Value').textContent = `${agg.ieSi} / ${agg.totalIE}`;
  document.getElementById('kpi1Sub').textContent = `${formatPct(agg.pctReporte)} reportaron (${agg.ieNo} IE pendientes)`;

  document.getElementById('kpi2Value').textContent = formatPct(agg.pctDocentes);
  document.getElementById('kpi2Sub').textContent = `${formatInt(agg.docentesSi)} SÍ de ${formatInt(agg.totalDocentes)} docentes`;

  document.getElementById('kpi3Value').textContent = formatPct(agg.pctEstudiantes);
  document.getElementById('kpi3Sub').textContent = `${formatInt(agg.estudiantesSi)} SÍ de ${formatInt(agg.totalEstudiantes)} estudiantes`;

  document.getElementById('kpi4Value').textContent = `${formatInt(agg.docentesNo)} Doc. · ${formatInt(agg.estudiantesNo)} Est.`;
  document.getElementById('kpi4Sub').textContent = 'No cumplieron la jornada';

  if (isAdmin) {
    renderDoughnutChart('reporteIE', 'chartReporteIE',
      ['IE Sí Reportaron', 'IE No Reportaron'],
      [agg.ieSi, agg.ieNo],
      ['#05b700', '#6e7c7c']
    );
  }

  renderDoughnutChart('docentes', 'chartDocentes',
    ['SÍ Cumplieron', 'NO Cumplieron'],
    [agg.docentesSi, agg.docentesNo],
    ['#094062', '#f9c900']
  );

  renderDoughnutChart('estudiantes', 'chartEstudiantes',
    ['SÍ Cumplieron', 'NO Cumplieron'],
    [agg.estudiantesSi, agg.estudiantesNo],
    ['#006b39', '#6e7c7c']
  );

  if (isAdmin) {
    renderMunicipiosChart(STATE.filteredRows);
  }
}

function renderDoughnutChart(key, canvasId, labels, data, colors) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return;

  if (STATE.charts[key]) {
    STATE.charts[key].data.labels = labels;
    STATE.charts[key].data.datasets[0].data = data;
    STATE.charts[key].update('none');
    return;
  }

  STATE.charts[key] = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: colors,
        borderColor: '#ffffff',
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 14, font: { size: 12 } } }
      }
    }
  });
}

function renderMunicipiosChart(rows) {
  const ctx = document.getElementById('chartMunicipios');
  if (!ctx) return;

  const grouped = {};
  rows.forEach(r => {
    const m = r.municipio || 'SIN MUNICIPIO';
    if (!grouped[m]) {
      grouped[m] = { tDoc: 0, sDoc: 0, tEst: 0, sEst: 0 };
    }
    if (r.totalDocentes !== null) grouped[m].tDoc += r.totalDocentes;
    if (r.docentesSi !== null) grouped[m].sDoc += r.docentesSi;
    if (r.totalEstudiantes !== null) grouped[m].tEst += r.totalEstudiantes;
    if (r.estudiantesSi !== null) grouped[m].sEst += r.estudiantesSi;
  });

  const labels = Object.keys(grouped).sort();
  const pctDoc = labels.map(m => grouped[m].tDoc > 0 ? +(grouped[m].sDoc / grouped[m].tDoc * 100).toFixed(1) : 0);
  const pctEst = labels.map(m => grouped[m].tEst > 0 ? +(grouped[m].sEst / grouped[m].tEst * 100).toFixed(1) : 0);

  if (STATE.charts.municipios) {
    STATE.charts.municipios.data.labels = labels;
    STATE.charts.municipios.data.datasets[0].data = pctDoc;
    STATE.charts.municipios.data.datasets[1].data = pctEst;
    STATE.charts.municipios.update('none');
    return;
  }

  STATE.charts.municipios = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: '% Cumplimiento Docentes', data: pctDoc, backgroundColor: '#094062', borderRadius: 4 },
        { label: '% Cumplimiento Estudiantes', data: pctEst, backgroundColor: '#05b700', borderRadius: 4 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { beginAtZero: true, max: 100, ticks: { callback: v => v + '%' } }
      },
      plugins: {
        legend: { position: 'top' }
      }
    }
  });
}

function showLoader(text) {
  document.getElementById('loaderText').textContent = text;
  document.getElementById('globalLoader').classList.remove('hidden');
}

function hideLoader() {
  document.getElementById('globalLoader').classList.add('hidden');
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const div = document.createElement('div');
  div.className = 'toast toast-' + type;
  div.textContent = message;
  container.appendChild(div);
  setTimeout(() => div.remove(), 4500);
}

function normalizeClientText(val) {
  return String(val === null || val === undefined ? '' : val)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatInt(val) {
  if (val === null || val === undefined || isNaN(val)) return '—';
  return Number(val).toLocaleString('es-CO');
}

function formatPct(val) {
  if (val === null || val === undefined || isNaN(val)) return '—';
  return (Number(val) * 100).toFixed(1) + '%';
}

function valueOrEmpty(val) {
  return (val === null || val === undefined) ? '' : val;
}

function escapeHtml(text) {
  return String(text === null || text === undefined ? '' : text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
