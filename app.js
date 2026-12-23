/**
 * ============================================================================
 * SEDCALDAS - Sistema Cese de Actividades (Frontend Quiosco)
 * Archivo: app.js
 * ============================================================================
 */

// REEMPLAZAR con la URL de implementación de Google Apps Script (termina en /exec)
const API_URL = 'https://script.google.com/macros/s/AKfycbwBnnCP2OJZxeGG0VYvlO8fbS9rAWDCROzvvv6Cf0ofYmqyohcQubK7zixN4COs2D0/exec';

const STATE = {
  token: null,
  user: null,
  sheets: [],
  currentSheet: '',
  rawRows: [],
  filteredRows: [],
  charts: {
    reporteIE: null,
    docentes: null,
    estudiantes: null,
    municipios: null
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
  document.getElementById('btnRefreshData').addEventListener('click', () => loadSheetData(STATE.currentSheet));
  document.getElementById('btnCreateSheet').addEventListener('click', onCreateSheet);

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
  STATE.token = null;
  STATE.user = null;
  STATE.rawRows = [];
  STATE.filteredRows = [];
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
  document.getElementById('authView').classList.add('hidden');
  document.getElementById('appView').classList.remove('hidden');

  const isAdmin = STATE.user.role === 'ADMINISTRADOR';

  document.getElementById('headerUserName').textContent = STATE.user.username;
  document.getElementById('headerUserRole').textContent = isAdmin
    ? 'ADMINISTRADOR · Solo Consulta y Gestión'
    : 'OPERADOR · CODDANE: ' + STATE.user.coddane;

  document.getElementById('adminCreateSheetBox').classList.toggle('hidden', !isAdmin);
  document.getElementById('adminFiltersBox').classList.toggle('hidden', !isAdmin);
  document.getElementById('chartReportCard').classList.toggle('hidden', !isAdmin);
  document.getElementById('chartMunicipiosCard').classList.toggle('hidden', !isAdmin);
  document.getElementById('kpiReportCard').classList.toggle('hidden', !isAdmin);

  await loadSheetsList();
}

async function loadSheetsList(selectSheetName = null) {
  try {
    const res = await apiCall({ action: 'getSheets', token: STATE.token }, 'Cargando pestañas...');
    // Filtro preventivo en cliente para ocultar "Instituciones" y "Usuarios"
    STATE.sheets = (res.sheets || []).filter(name => {
      const norm = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      return norm !== 'instituciones' && norm !== 'usuarios';
    });

    const selector = document.getElementById('sheetSelector');
    selector.innerHTML = '';

    STATE.sheets.forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name === res.templateSheet ? name + ' (Plantilla)' : name;
      selector.appendChild(opt);
    });

    if (STATE.sheets.length > 0) {
      const target = (selectSheetName && STATE.sheets.includes(selectSheetName))
        ? selectSheetName
        : STATE.sheets[0];
      selector.value = target;
      await loadSheetData(target);
    }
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

  document.getElementById('tableTitle').textContent = 'Matriz de Tabulación — Pestaña: ' + STATE.currentSheet;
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

  // Fila de totales consolidados al final del archivo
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

  // Ajuste de anchos de columna para mejor lectura en Excel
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
  const isAdmin = STATE.user.role === 'ADMINISTRADOR';

  document.getElementById('kpi1Value').textContent = `${agg.ieSi} / ${agg.totalIE}`;
  document.getElementById('kpi1Sub').textContent = `${formatPct(agg.pctReporte)} reportaron (${agg.ieNo} pendientes)`;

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
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
