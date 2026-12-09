// @ts-nocheck
import React, { useState, useEffect } from 'react';
import { Users, Clock, AlertTriangle, DollarSign, Settings, PlusCircle, Edit3, Trash2, Printer, CheckCircle, XCircle } from 'lucide-react';

const getTodayLocal = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const getFirstOfMonthLocal = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
};

const formatTimeShort = (isoStr) => {
  if (!isoStr) return '-';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const toTimeInputValue = (isoStr) => {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const combineDateAndTime = (dateStr, timeStr) => {
  if (!dateStr || !timeStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0).toISOString();
};

const calcHoursWorked = (checkIn, checkOut) => {
  if (!checkIn || !checkOut) return '-';
  const diffMs = new Date(checkOut) - new Date(checkIn);
  if (isNaN(diffMs) || diffMs <= 0) return '-';
  const totalMins = Math.round(diffMs / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hrs}h ${mins}m`;
};

const computeRuleAmount = (rule, emp, qtyVal, manualVal) => {
  if (!rule) return 0;
  const baseSalary = parseFloat(emp?.base_salary) || 0;
  const defVal = parseFloat(rule.default_value) || 0;
  if (rule.calc_mode === 'fijo') return defVal;
  if (rule.calc_mode === 'porcentaje') return (baseSalary * defVal) / 100;
  if (rule.calc_mode === 'hora') return (parseFloat(qtyVal) || 1) * defVal;
  return parseFloat(manualVal) || 0;
};

// --- RELOJ DE ENTRADA / SALIDA PARA PANTALLA DE LOGIN ---
export function ClockModal({ supabase, onClose }) {
  const [clockPin, setClockPin] = useState('');
  const [clockMessage, setClockMessage] = useState(null);
  const [processing, setProcessing] = useState(false);

  const handleClockAction = async (action) => {
    if (!clockPin.trim()) return setClockMessage({ type: 'error', text: 'Ingresa tu PIN.' });
    setProcessing(true);
    setClockMessage(null);
    try {
      const { data: emp, error: empErr } = await supabase
        .from('staff')
        .select('*')
        .eq('pin', clockPin.trim())
        .maybeSingle();

      if (empErr || !emp) {
        setClockMessage({ type: 'error', text: 'PIN incorrecto.' });
        return;
      }
      if (emp.is_active === false) {
        setClockMessage({ type: 'error', text: 'Usuario inactivo. Consulta con Gerencia.' });
        return;
      }

      const today = getTodayLocal();
      const nowIso = new Date().toISOString();

      if (action === 'in') {
        const { data: existingOpen, error: checkErr } = await supabase
          .from('staff_attendance')
          .select('*')
          .eq('staff_id', String(emp.id))
          .is('check_out', null)
          .order('check_in', { ascending: false })
          .limit(1);

        if (checkErr) throw checkErr;

        if (existingOpen && existingOpen.length > 0 && existingOpen[0].check_in) {
          setClockMessage({
            type: 'error',
            text: `${emp.name}, ya tienes una entrada abierta (${existingOpen[0].work_date} a las ${formatTimeShort(existingOpen[0].check_in)}).`
          });
          return;
        }

        const { error: insErr } = await supabase.from('staff_attendance').insert([{
          staff_id: String(emp.id),
          staff_name: emp.name,
          work_date: today,
          status: 'asistio',
          check_in: nowIso,
          overtime_hours: 0,
          notes: '',
          registered_by: 'Reloj PIN'
        }]);
        if (insErr) throw insErr;

        setClockMessage({
          type: 'success',
          text: `✅ ENTRADA registrada para ${emp.name} a las ${formatTimeShort(nowIso)}`
        });
        setClockPin('');
      } else {
        const { data: openShifts, error: findErr } = await supabase
          .from('staff_attendance')
          .select('*')
          .eq('staff_id', String(emp.id))
          .not('check_in', 'is', null)
          .is('check_out', null)
          .order('check_in', { ascending: false })
          .limit(1);

        if (findErr) throw findErr;

        if (!openShifts || openShifts.length === 0) {
          setClockMessage({
            type: 'error',
            text: `${emp.name}, no tienes una entrada abierta pendiente de salida.`
          });
          return;
        }

        const openShift = openShifts[0];
        const { error: updErr } = await supabase
          .from('staff_attendance')
          .update({ check_out: nowIso })
          .eq('id', openShift.id);

        if (updErr) throw updErr;

        setClockMessage({
          type: 'success',
          text: `✅ SALIDA registrada para ${emp.name} a las ${formatTimeShort(nowIso)} (Jornada: ${calcHoursWorked(openShift.check_in, nowIso)})`
        });
        setClockPin('');
      }
    } catch (e) {
      setClockMessage({ type: 'error', text: 'Error: ' + e.message });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-80 z-50 flex items-center justify-center p-4">
      <div className="bg-white text-gray-900 rounded-xl shadow-2xl w-full max-w-sm p-6 space-y-4">
        <div className="flex justify-between items-center border-b pb-2">
          <h2 className="font-bold text-lg flex items-center gap-2">
            <Clock className="text-yellow-600" /> Reloj de Asistencia
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700">
            <XCircle size={22} />
          </button>
        </div>
        <div className="text-center text-sm text-gray-500">
          {new Date().toLocaleDateString()} • <strong>{formatTimeShort(new Date().toISOString())}</strong>
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Ingresa tu PIN personal</label>
          <input
            type="password"
            inputMode="numeric"
            placeholder="****"
            className="border-2 border-gray-300 focus:border-yellow-500 focus:outline-none p-3 rounded-lg w-full text-center text-2xl tracking-widest font-bold"
            value={clockPin}
            onChange={e => setClockPin(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button
            disabled={processing}
            onClick={() => handleClockAction('in')}
            className="bg-green-600 hover:bg-green-700 text-white py-3 rounded-lg font-bold disabled:opacity-50"
          >
            ENTRADA
          </button>
          <button
            disabled={processing}
            onClick={() => handleClockAction('out')}
            className="bg-orange-600 hover:bg-orange-700 text-white py-3 rounded-lg font-bold disabled:opacity-50"
          >
            SALIDA
          </button>
        </div>
        {clockMessage && (
          <div
            className={`p-3 rounded text-sm font-bold text-center ${
              clockMessage.type === 'success'
                ? 'bg-green-100 text-green-800 border border-green-300'
                : 'bg-red-100 text-red-700 border border-red-300'
            }`}
          >
            {clockMessage.text}
          </div>
        )}
      </div>
    </div>
  );
}

// --- MÓDULO PRINCIPAL DE NÓMINA Y CONTROL DE PERSONAL ---
export default function NominaModule({
  supabase,
  user,
  tasa,
  currentSession,
  initialSubView = 'asistencia',
  onStaffChange
}) {
  const [nominaSubView, setNominaSubView] = useState(initialSubView);
  const [staffList, setStaffList] = useState([]);
  const [payrollRules, setPayrollRules] = useState([]);
  const [attendanceList, setAttendanceList] = useState([]);
  const [adjustmentsList, setAdjustmentsList] = useState([]);
  const [payrollTablesMissing, setPayrollTablesMissing] = useState(false);
  const [processing, setProcessing] = useState(false);

  // Filtros y formularios
  const [attendanceDateFilter, setAttendanceDateFilter] = useState(getTodayLocal());
  const [showAllAttendance, setShowAllAttendance] = useState(false);
  const [incidentFilter, setIncidentFilter] = useState('pendientes');
  const [payrollDates, setPayrollDates] = useState({ start: getFirstOfMonthLocal(), end: getTodayLocal() });
  const [payrollPrintData, setPayrollPrintData] = useState(null);

  const [newAttendance, setNewAttendance] = useState({
    staffId: '',
    workDate: getTodayLocal(),
    status: 'asistio',
    checkInTime: '',
    checkOutTime: '',
    overtimeHours: '0',
    applyRuleId: '',
    notes: ''
  });

  const [newIncident, setNewIncident] = useState({
    staffId: '',
    ruleId: '',
    incidentDate: getTodayLocal(),
    qty: '1',
    amountUsd: '',
    notes: ''
  });

  const [newRule, setNewRule] = useState({
    name: '',
    type: 'deduccion',
    calc_mode: 'fijo',
    default_value: '0'
  });

  // Modales de edición (solo owner)
  const [editingAttendance, setEditingAttendance] = useState(null);
  const [editingIncident, setEditingIncident] = useState(null);
  const [editingStaff, setEditingStaff] = useState(null);
  const [editingRule, setEditingRule] = useState(null);

  const numericTasa = parseFloat(tasa) || 0;

  useEffect(() => {
    setNominaSubView(initialSubView);
  }, [initialSubView]);

  const loadNominaData = async () => {
    const [s, r, att, adj] = await Promise.all([
      supabase.from('staff').select('*').order('name'),
      supabase.from('payroll_rules').select('*').order('name'),
      supabase.from('staff_attendance').select('*').order('work_date', { ascending: false }).order('created_at', { ascending: false }).limit(200),
      supabase.from('payroll_adjustments').select('*').order('incident_date', { ascending: false }).order('created_at', { ascending: false }).limit(200)
    ]);

    if (s.data) setStaffList(s.data);
    if (r.error || att.error || adj.error) {
      setPayrollTablesMissing(true);
    } else {
      setPayrollTablesMissing(false);
      setPayrollRules(r.data || []);
      setAttendanceList(att.data || []);
      setAdjustmentsList(adj.data || []);
    }
  };

  useEffect(() => {
    loadNominaData();
  }, []);

  // --- ASISTENCIA ---
  const handleRegisterAttendance = async () => {
    if (payrollTablesMissing) return alert('Primero ejecuta el script SQL de nómina en Supabase.');
    if (!newAttendance.staffId || !newAttendance.workDate) return alert('Selecciona empleado y fecha.');
    const emp = staffList.find(s => String(s.id) === String(newAttendance.staffId));
    if (!emp) return;

    setProcessing(true);
    try {
      const checkInIso = combineDateAndTime(newAttendance.workDate, newAttendance.checkInTime);
      const checkOutIso = combineDateAndTime(newAttendance.workDate, newAttendance.checkOutTime);

      const { error } = await supabase.from('staff_attendance').insert([{
        staff_id: String(emp.id),
        staff_name: emp.name,
        work_date: newAttendance.workDate,
        status: newAttendance.status,
        check_in: checkInIso,
        check_out: checkOutIso,
        overtime_hours: parseFloat(newAttendance.overtimeHours) || 0,
        notes: newAttendance.notes.trim(),
        registered_by: user.name
      }]);
      if (error) throw error;

      if (newAttendance.applyRuleId) {
        const rule = payrollRules.find(r => String(r.id) === String(newAttendance.applyRuleId));
        if (rule) {
          let amt = computeRuleAmount(rule, emp, 1, 0);
          if (rule.calc_mode === 'variable') {
            const v = prompt(`Monto ($) para "${rule.name}":`, '0');
            amt = parseFloat(v) || 0;
          }
          if (amt > 0) {
            await supabase.from('payroll_adjustments').insert([{
              staff_id: String(emp.id),
              staff_name: emp.name,
              rule_name: rule.name,
              type: rule.type,
              amount_usd: amt,
              incident_date: newAttendance.workDate,
              notes: newAttendance.notes.trim() || `Asociado a ${newAttendance.status}`,
              is_paid: false,
              registered_by: user.name
            }]);
          }
        }
      }

      setNewAttendance({
        staffId: '',
        workDate: getTodayLocal(),
        status: 'asistio',
        checkInTime: '',
        checkOutTime: '',
        overtimeHours: '0',
        applyRuleId: '',
        notes: ''
      });
      alert('Asistencia registrada ✅');
      await loadNominaData();
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleSaveEditAttendance = async () => {
    if (user.role !== 'owner' || !editingAttendance) return;
    setProcessing(true);
    try {
      const { error } = await supabase.from('staff_attendance').update({
        work_date: editingAttendance.work_date,
        status: editingAttendance.status,
        check_in: combineDateAndTime(editingAttendance.work_date, editingAttendance.checkInTime),
        check_out: combineDateAndTime(editingAttendance.work_date, editingAttendance.checkOutTime),
        overtime_hours: parseFloat(editingAttendance.overtime_hours) || 0,
        notes: editingAttendance.notes || ''
      }).eq('id', editingAttendance.id);
      if (error) throw error;
      setEditingAttendance(null);
      await loadNominaData();
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleDeleteAttendance = async (id) => {
    if (user.role !== 'owner') return alert('Solo el Dueño puede eliminar registros.');
    if (!confirm('¿Eliminar este registro de asistencia?')) return;
    await supabase.from('staff_attendance').delete().eq('id', id);
    await loadNominaData();
  };

  // --- INCIDENCIAS / SANCIONES / BONOS ---
  const handleRegisterIncident = async () => {
    if (payrollTablesMissing) return alert('Primero ejecuta el script SQL de nómina en Supabase.');
    if (!newIncident.staffId || !newIncident.ruleId) return alert('Selecciona empleado y concepto.');
    const emp = staffList.find(s => String(s.id) === String(newIncident.staffId));
    const rule = payrollRules.find(r => String(r.id) === String(newIncident.ruleId));
    if (!emp || !rule) return;

    const amount = computeRuleAmount(rule, emp, newIncident.qty, newIncident.amountUsd);
    if (!amount || amount <= 0) return alert('El monto debe ser mayor a 0. Revisa el valor o el sueldo base del empleado.');

    setProcessing(true);
    try {
      const { error } = await supabase.from('payroll_adjustments').insert([{
        staff_id: String(emp.id),
        staff_name: emp.name,
        rule_name: rule.name,
        type: rule.type,
        amount_usd: amount,
        incident_date: newIncident.incidentDate || getTodayLocal(),
        notes: newIncident.notes.trim(),
        is_paid: false,
        registered_by: user.name
      }]);
      if (error) throw error;

      setNewIncident({
        staffId: '',
        ruleId: '',
        incidentDate: getTodayLocal(),
        qty: '1',
        amountUsd: '',
        notes: ''
      });
      alert('Incidencia registrada ✅');
      await loadNominaData();
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleSaveEditIncident = async () => {
    if (user.role !== 'owner' || !editingIncident) return;
    setProcessing(true);
    try {
      const { error } = await supabase.from('payroll_adjustments').update({
        incident_date: editingIncident.incident_date,
        type: editingIncident.type,
        amount_usd: parseFloat(editingIncident.amount_usd) || 0,
        notes: editingIncident.notes || '',
        is_paid: Boolean(editingIncident.is_paid)
      }).eq('id', editingIncident.id);
      if (error) throw error;
      setEditingIncident(null);
      await loadNominaData();
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleDeleteIncident = async (id) => {
    if (user.role !== 'owner') return alert('Solo el Dueño puede eliminar incidencias.');
    if (!confirm('¿Eliminar esta incidencia?')) return;
    await supabase.from('payroll_adjustments').delete().eq('id', id);
    await loadNominaData();
  };

  // --- REGLAS Y PERSONAL (SOLO OWNER) ---
  const handleAddStaff = async () => {
    if (user.role !== 'owner') return alert('Solo el Dueño puede agregar personal.');
    const name = prompt('Nombre:');
    if (!name) return;
    const role = prompt('Rol (owner, manager, caja, mesero, cocina):', 'mesero');
    if (!role) return;
    const pin = prompt('PIN:');
    if (!pin) return;
    await supabase.from('staff').insert([{ name: name.trim(), role: role.trim().toLowerCase(), pin: pin.trim(), is_active: true }]);
    await loadNominaData();
    if (onStaffChange) await onStaffChange();
  };

  const handleDeleteStaff = async (emp) => {
    if (user.role !== 'owner') return alert('Solo Dueño');
    if (!confirm(`¿Eliminar a ${emp.name}?`)) return;
    await supabase.from('staff').delete().eq('id', emp.id);
    await loadNominaData();
    if (onStaffChange) await onStaffChange();
  };

  const handleSaveEditStaff = async () => {
    if (user.role !== 'owner' || !editingStaff) return;
    setProcessing(true);
    try {
      const { error } = await supabase.from('staff').update({
        name: editingStaff.name.trim(),
        role: editingStaff.role,
        pin: editingStaff.pin,
        base_salary: parseFloat(editingStaff.base_salary) || 0,
        pay_frequency: editingStaff.pay_frequency || 'quincenal',
        overtime_rate: parseFloat(editingStaff.overtime_rate) || 0,
        is_active: editingStaff.is_active !== false
      }).eq('id', editingStaff.id);
      if (error) throw error;
      setEditingStaff(null);
      await loadNominaData();
      if (onStaffChange) await onStaffChange();
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleAddPayrollRule = async () => {
    if (user.role !== 'owner') return alert('Solo el Dueño puede configurar reglas.');
    if (!newRule.name.trim()) return alert('Ingresa el nombre del concepto.');
    setProcessing(true);
    try {
      const { error } = await supabase.from('payroll_rules').insert([{
        name: newRule.name.trim(),
        type: newRule.type,
        calc_mode: newRule.calc_mode,
        default_value: newRule.calc_mode === 'variable' ? 0 : (parseFloat(newRule.default_value) || 0),
        is_active: true
      }]);
      if (error) throw error;
      setNewRule({ name: '', type: 'deduccion', calc_mode: 'fijo', default_value: '0' });
      await loadNominaData();
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleSaveEditRule = async () => {
    if (user.role !== 'owner' || !editingRule) return;
    setProcessing(true);
    try {
      const { error } = await supabase.from('payroll_rules').update({
        name: editingRule.name.trim(),
        type: editingRule.type,
        calc_mode: editingRule.calc_mode,
        default_value: editingRule.calc_mode === 'variable' ? 0 : (parseFloat(editingRule.default_value) || 0)
      }).eq('id', editingRule.id);
      if (error) throw error;
      setEditingRule(null);
      await loadNominaData();
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setProcessing(false);
    }
  };

  // --- CÁLCULO Y LIQUIDACIÓN ---
  const getPayrollSummaryRows = () => {
    const start = payrollDates.start;
    const end = payrollDates.end;
    return staffList
      .filter(s => s.is_active !== false)
      .map(emp => {
        const empAtt = attendanceList.filter(a =>
          String(a.staff_id) === String(emp.id) &&
          (!start || a.work_date >= start) &&
          (!end || a.work_date <= end)
        );
        const empAdj = adjustmentsList.filter(a =>
          String(a.staff_id) === String(emp.id) &&
          !a.is_paid &&
          (!start || a.incident_date >= start) &&
          (!end || a.incident_date <= end)
        );
        const daysWorked = empAtt.filter(a => a.status === 'asistio' || a.status === 'retardo').length;
        const lates = empAtt.filter(a => a.status === 'retardo').length;
        const absences = empAtt.filter(a => a.status === 'falta').length;
        const overtimeHours = empAtt.reduce((s, a) => s + (parseFloat(a.overtime_hours) || 0), 0);
        const overtimePay = overtimeHours * (parseFloat(emp.overtime_rate) || 0);
        const bonuses = empAdj.filter(a => a.type === 'bono').reduce((s, a) => s + (parseFloat(a.amount_usd) || 0), 0);
        const deductions = empAdj.filter(a => a.type !== 'bono').reduce((s, a) => s + (parseFloat(a.amount_usd) || 0), 0);
        const baseSalary = parseFloat(emp.base_salary) || 0;
        const netUsd = Math.max(0, baseSalary + overtimePay + bonuses - deductions);
        return {
          emp,
          daysWorked,
          lates,
          absences,
          overtimeHours,
          overtimePay,
          bonuses,
          deductions,
          baseSalary,
          netUsd,
          pendingAdjustmentIds: empAdj.map(a => a.id)
        };
      });
  };

  const handlePrintPayroll = () => {
    const rows = getPayrollSummaryRows();
    setPayrollPrintData({
      start: payrollDates.start,
      end: payrollDates.end,
      tasa_calculo: numericTasa,
      generated_at: new Date().toLocaleString(),
      generated_by: user.name,
      rows,
      totalUsd: rows.reduce((s, r) => s + r.netUsd, 0)
    });
    setTimeout(() => window.print(), 400);
  };

  const handleLiquidatePayroll = async () => {
    if (user.role !== 'owner') return alert('Solo el Dueño puede liquidar nóminas.');
    const rows = getPayrollSummaryRows();
    const totalNet = rows.reduce((s, r) => s + r.netUsd, 0);
    const allPendingIds = rows.flatMap(r => r.pendingAdjustmentIds);

    if (!confirm(`¿Liquidar nómina del ${payrollDates.start} al ${payrollDates.end} por un total de $${totalNet.toFixed(2)}? Se marcarán ${allPendingIds.length} incidencias pendientes como liquidadas.`)) return;

    setProcessing(true);
    try {
      if (allPendingIds.length > 0) {
        await supabase.from('payroll_adjustments').update({ is_paid: true }).in('id', allPendingIds);
      }

      if (currentSession && totalNet > 0 && confirm(`¿Registrar $${totalNet.toFixed(2)} también como GASTO DE NÓMINA en la caja actual (#${currentSession.id})?`)) {
        await supabase.from('expenses').insert([{
          description: `Pago de Nómina (${payrollDates.start} al ${payrollDates.end})`,
          amount: totalNet,
          category: 'Nomina',
          registered_by: user.name,
          session_id: currentSession.id
        }]);
        if (onStaffChange) await onStaffChange();
      }

      alert('Nómina liquidada correctamente ✅');
      await loadNominaData();
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <>
      <div className="max-w-7xl mx-auto p-4 bg-white rounded shadow-lg mt-4 space-y-6 no-print">
        <div className="flex flex-wrap justify-between items-center border-b pb-4 gap-3">
          <div>
            <h2 className="text-2xl font-bold flex items-center gap-2">
              <Users className="text-yellow-600" /> Nómina y Control de Personal
            </h2>
            <p className="text-xs text-gray-500">
              {user.role === 'owner'
                ? 'Acceso Total (Registro, Edición y Configuración)'
                : 'Modo Gerencia (Registro de asistencias e incidencias)'}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-sm">
            <button onClick={() => setNominaSubView('asistencia')} className={`font-bold pb-1 flex items-center gap-1 ${nominaSubView === 'asistencia' ? 'text-yellow-600 border-b-2 border-yellow-600' : 'text-gray-500'}`}><Clock size={16} /> ASISTENCIA</button>
            <button onClick={() => setNominaSubView('incidencias')} className={`font-bold pb-1 flex items-center gap-1 ${nominaSubView === 'incidencias' ? 'text-yellow-600 border-b-2 border-yellow-600' : 'text-gray-500'}`}><AlertTriangle size={16} /> INCIDENCIAS</button>
            <button onClick={() => setNominaSubView('liquidacion')} className={`font-bold pb-1 flex items-center gap-1 ${nominaSubView === 'liquidacion' ? 'text-yellow-600 border-b-2 border-yellow-600' : 'text-gray-500'}`}><DollarSign size={16} /> LIQUIDACIÓN</button>
            <button onClick={() => setNominaSubView('config')} className={`font-bold pb-1 flex items-center gap-1 ${nominaSubView === 'config' ? 'text-yellow-600 border-b-2 border-yellow-600' : 'text-gray-500'}`}><Settings size={16} /> CONFIGURACIÓN</button>
          </div>
        </div>

        {payrollTablesMissing && (
          <div className="p-4 bg-yellow-50 border border-yellow-400 text-yellow-900 rounded text-sm">
            <strong>Faltan tablas de nómina en Supabase.</strong> Verifica que se hayan creado <code>payroll_rules</code>, <code>staff_attendance</code> y <code>payroll_adjustments</code>.
          </div>
        )}

        {/* 1. ASISTENCIA */}
        {nominaSubView === 'asistencia' && (
          <div className="space-y-6">
            <div className="bg-gray-50 border rounded-lg p-4">
              <h3 className="font-bold text-md mb-3 flex items-center gap-2">
                <Clock size={18} className="text-blue-600" /> Registrar Asistencia, Falta o Retardo
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Empleado</label>
                  <select className="border p-2 rounded w-full bg-white" value={newAttendance.staffId} onChange={e => setNewAttendance({ ...newAttendance, staffId: e.target.value })}>
                    <option value="">Seleccionar...</option>
                    {staffList.filter(s => s.is_active !== false).map(s => (
                      <option key={s.id} value={s.id}>{s.name} ({s.role})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Fecha</label>
                  <input type="date" className="border p-2 rounded w-full bg-white" value={newAttendance.workDate} onChange={e => setNewAttendance({ ...newAttendance, workDate: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Estado</label>
                  <select className="border p-2 rounded w-full bg-white" value={newAttendance.status} onChange={e => setNewAttendance({ ...newAttendance, status: e.target.value })}>
                    <option value="asistio">Asistió</option>
                    <option value="retardo">Retardo</option>
                    <option value="falta">Falta</option>
                    <option value="permiso">Permiso / Libre</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Horas Extras</label>
                  <input type="number" step="0.5" min="0" className="border p-2 rounded w-full bg-white" value={newAttendance.overtimeHours} onChange={e => setNewAttendance({ ...newAttendance, overtimeHours: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Hora Llegada (Opcional)</label>
                  <input type="time" className="border p-2 rounded w-full bg-white" value={newAttendance.checkInTime} onChange={e => setNewAttendance({ ...newAttendance, checkInTime: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Hora Salida (Opcional)</label>
                  <input type="time" className="border p-2 rounded w-full bg-white" value={newAttendance.checkOutTime} onChange={e => setNewAttendance({ ...newAttendance, checkOutTime: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Aplicar Sanción/Bono (Opcional)</label>
                  <select className="border p-2 rounded w-full bg-white" value={newAttendance.applyRuleId} onChange={e => setNewAttendance({ ...newAttendance, applyRuleId: e.target.value })}>
                    <option value="">Ninguno</option>
                    {payrollRules.filter(r => r.is_active !== false).map(r => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.type === 'bono' ? '+' : '-'}{r.calc_mode === 'porcentaje' ? `${r.default_value}%` : r.calc_mode === 'variable' ? 'Variable' : `$${r.default_value}`})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Observación</label>
                  <input placeholder="Ej: Llegó 20 min tarde..." className="border p-2 rounded w-full bg-white" value={newAttendance.notes} onChange={e => setNewAttendance({ ...newAttendance, notes: e.target.value })} />
                </div>
              </div>
              <button onClick={handleRegisterAttendance} disabled={processing || payrollTablesMissing} className="mt-3 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded font-bold disabled:opacity-50">
                Guardar Asistencia
              </button>
            </div>

            <div>
              <div className="flex flex-wrap justify-between items-center mb-3 gap-2">
                <div className="flex items-center gap-2">
                  <label className="text-sm font-bold text-gray-700">Fecha:</label>
                  <input type="date" disabled={showAllAttendance} className="border p-1.5 rounded text-sm" value={attendanceDateFilter} onChange={e => setAttendanceDateFilter(e.target.value)} />
                  <label className="flex items-center gap-1 text-xs font-bold text-gray-600 cursor-pointer ml-2">
                    <input type="checkbox" checked={showAllAttendance} onChange={e => setShowAllAttendance(e.target.checked)} />
                    Ver historial reciente
                  </label>
                </div>
                {user.role !== 'owner' && <span className="text-xs text-gray-500 italic">Solo el Dueño puede editar o borrar asistencias.</span>}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border text-sm">
                  <thead>
                    <tr className="bg-gray-100 border-b">
                      <th className="p-2.5">Fecha</th>
                      <th className="p-2.5">Empleado</th>
                      <th className="p-2.5">Estado</th>
                      <th className="p-2.5">Entrada</th>
                      <th className="p-2.5">Salida</th>
                      <th className="p-2.5">Jornada</th>
                      <th className="p-2.5">H. Extras</th>
                      <th className="p-2.5">Notas</th>
                      <th className="p-2.5">Reg. Por</th>
                      {user.role === 'owner' && <th className="p-2.5 text-right">Acciones</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const filtered = showAllAttendance
                        ? attendanceList
                        : attendanceList.filter(a => a.work_date === attendanceDateFilter);
                      if (filtered.length === 0) {
                        return <tr><td colSpan={user.role === 'owner' ? 10 : 9} className="p-6 text-center text-gray-400 italic">No hay registros para esta fecha.</td></tr>;
                      }
                      return filtered.map(a => (
                        <tr key={a.id} className="border-b hover:bg-gray-50">
                          <td className="p-2.5 font-mono text-xs">{a.work_date}</td>
                          <td className="p-2.5 font-bold">{a.staff_name}</td>
                          <td className="p-2.5">
                            <span className={`text-xs px-2 py-0.5 rounded font-bold uppercase ${
                              a.status === 'asistio' ? 'bg-green-100 text-green-800' :
                              a.status === 'retardo' ? 'bg-yellow-100 text-yellow-800' :
                              a.status === 'falta' ? 'bg-red-100 text-red-800' : 'bg-gray-200 text-gray-700'
                            }`}>{a.status}</span>
                          </td>
                          <td className="p-2.5 font-mono">{formatTimeShort(a.check_in)}</td>
                          <td className="p-2.5 font-mono">{formatTimeShort(a.check_out)}</td>
                          <td className="p-2.5 text-xs font-bold text-blue-700">{calcHoursWorked(a.check_in, a.check_out)}</td>
                          <td className="p-2.5 font-bold">{Number(a.overtime_hours || 0) > 0 ? `${a.overtime_hours}h` : '-'}</td>
                          <td className="p-2.5 text-xs text-gray-600">{a.notes || '-'}</td>
                          <td className="p-2.5 text-xs">{a.registered_by || '-'}</td>
                          {user.role === 'owner' && (
                            <td className="p-2.5 text-right flex justify-end gap-1">
                              <button onClick={() => setEditingAttendance({ ...a, checkInTime: toTimeInputValue(a.check_in), checkOutTime: toTimeInputValue(a.check_out) })} className="text-blue-600 hover:bg-blue-50 p-1.5 rounded"><Edit3 size={16} /></button>
                              <button onClick={() => handleDeleteAttendance(a.id)} className="text-red-600 hover:bg-red-50 p-1.5 rounded"><Trash2 size={16} /></button>
                            </td>
                          )}
                        </tr>
                      ));
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 2. INCIDENCIAS */}
        {nominaSubView === 'incidencias' && (
          <div className="space-y-6">
            <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
              <h3 className="font-bold text-md text-orange-900 mb-3 flex items-center gap-2">
                <AlertTriangle size={18} /> Registrar Sanción, Deducción (Error en Comanda, etc.) o Bono
              </h3>
              {(() => {
                const selectedEmp = staffList.find(s => String(s.id) === String(newIncident.staffId));
                const selectedRule = payrollRules.find(r => String(r.id) === String(newIncident.ruleId));
                const previewAmt = computeRuleAmount(selectedRule, selectedEmp, newIncident.qty, newIncident.amountUsd);

                return (
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Empleado</label>
                      <select className="border p-2 rounded w-full bg-white" value={newIncident.staffId} onChange={e => setNewIncident({ ...newIncident, staffId: e.target.value })}>
                        <option value="">Seleccionar...</option>
                        {staffList.filter(s => s.is_active !== false).map(s => <option key={s.id} value={s.id}>{s.name} ({s.role})</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Concepto / Regla</label>
                      <select className="border p-2 rounded w-full bg-white" value={newIncident.ruleId} onChange={e => setNewIncident({ ...newIncident, ruleId: e.target.value, qty: '1', amountUsd: '' })}>
                        <option value="">Seleccionar...</option>
                        {payrollRules.filter(r => r.is_active !== false).map(r => (
                          <option key={r.id} value={r.id}>[{r.type === 'bono' ? 'BONO' : 'DESC'}] {r.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Fecha</label>
                      <input type="date" className="border p-2 rounded w-full bg-white" value={newIncident.incidentDate} onChange={e => setNewIncident({ ...newIncident, incidentDate: e.target.value })} />
                    </div>
                    <div>
                      {selectedRule?.calc_mode === 'hora' ? (
                        <>
                          <label className="block text-xs font-bold text-gray-700 mb-1">Cant. (Hrs/Und) × ${selectedRule.default_value}</label>
                          <input type="number" step="0.5" min="0.5" className="border p-2 rounded w-full bg-white" value={newIncident.qty} onChange={e => setNewIncident({ ...newIncident, qty: e.target.value })} />
                        </>
                      ) : selectedRule?.calc_mode === 'variable' ? (
                        <>
                          <label className="block text-xs font-bold text-gray-700 mb-1">Monto Exacto ($)</label>
                          <input type="number" step="0.01" min="0" placeholder="Ej: 6.50" className="border p-2 rounded w-full bg-white" value={newIncident.amountUsd} onChange={e => setNewIncident({ ...newIncident, amountUsd: e.target.value })} />
                        </>
                      ) : (
                        <>
                          <label className="block text-xs font-bold text-gray-700 mb-1">Monto Calculado ($)</label>
                          <div className="border p-2 rounded w-full bg-gray-100 font-bold text-gray-800">
                            ${previewAmt.toFixed(2)} {selectedRule?.calc_mode === 'porcentaje' && `(${selectedRule.default_value}% base)`}
                          </div>
                        </>
                      )}
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-xs font-bold text-gray-700 mb-1">Detalle / Motivo</label>
                      <input placeholder="Ej: Error en comanda Mesa 5, meta de ventas cumplida..." className="border p-2 rounded w-full bg-white" value={newIncident.notes} onChange={e => setNewIncident({ ...newIncident, notes: e.target.value })} />
                    </div>
                    <div className="flex items-end">
                      <button onClick={handleRegisterIncident} disabled={processing || payrollTablesMissing} className="w-full bg-orange-600 hover:bg-orange-700 text-white py-2 rounded font-bold disabled:opacity-50">
                        Aplicar (${previewAmt.toFixed(2)})
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div>
              <div className="flex flex-wrap justify-between items-center mb-3 gap-2">
                <div className="flex gap-2 text-xs">
                  <button onClick={() => setIncidentFilter('pendientes')} className={`px-3 py-1 rounded-full font-bold ${incidentFilter === 'pendientes' ? 'bg-gray-900 text-yellow-400' : 'bg-gray-100 text-gray-600'}`}>Pendientes de Pago</button>
                  <button onClick={() => setIncidentFilter('liquidadas')} className={`px-3 py-1 rounded-full font-bold ${incidentFilter === 'liquidadas' ? 'bg-gray-900 text-yellow-400' : 'bg-gray-100 text-gray-600'}`}>Liquidadas</button>
                  <button onClick={() => setIncidentFilter('todas')} className={`px-3 py-1 rounded-full font-bold ${incidentFilter === 'todas' ? 'bg-gray-900 text-yellow-400' : 'bg-gray-100 text-gray-600'}`}>Todas</button>
                </div>
                {user.role !== 'owner' && <span className="text-xs text-gray-500 italic">Solo el Dueño puede modificar o eliminar incidencias.</span>}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border text-sm">
                  <thead>
                    <tr className="bg-gray-100 border-b">
                      <th className="p-2.5">Fecha</th>
                      <th className="p-2.5">Empleado</th>
                      <th className="p-2.5">Concepto</th>
                      <th className="p-2.5">Tipo</th>
                      <th className="p-2.5 text-right">Monto ($)</th>
                      <th className="p-2.5">Detalle</th>
                      <th className="p-2.5">Estado</th>
                      <th className="p-2.5">Reg. Por</th>
                      {user.role === 'owner' && <th className="p-2.5 text-right">Acciones</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const filtered = adjustmentsList.filter(a =>
                        incidentFilter === 'todas' ? true : incidentFilter === 'liquidadas' ? a.is_paid : !a.is_paid
                      );
                      if (filtered.length === 0) {
                        return <tr><td colSpan={user.role === 'owner' ? 9 : 8} className="p-6 text-center text-gray-400 italic">No hay incidencias en esta categoría.</td></tr>;
                      }
                      return filtered.map(a => (
                        <tr key={a.id} className="border-b hover:bg-gray-50">
                          <td className="p-2.5 font-mono text-xs">{a.incident_date}</td>
                          <td className="p-2.5 font-bold">{a.staff_name}</td>
                          <td className="p-2.5">{a.rule_name}</td>
                          <td className="p-2.5">
                            <span className={`text-xs px-2 py-0.5 rounded font-bold uppercase ${a.type === 'bono' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>{a.type}</span>
                          </td>
                          <td className={`p-2.5 text-right font-bold ${a.type === 'bono' ? 'text-green-700' : 'text-red-600'}`}>
                            {a.type === 'bono' ? '+' : '-'}${Number(a.amount_usd).toFixed(2)}
                          </td>
                          <td className="p-2.5 text-xs text-gray-600">{a.notes || '-'}</td>
                          <td className="p-2.5">
                            <span className={`text-xs px-2 py-0.5 rounded font-bold ${a.is_paid ? 'bg-gray-200 text-gray-700' : 'bg-yellow-100 text-yellow-800'}`}>
                              {a.is_paid ? 'Liquidada' : 'Pendiente'}
                            </span>
                          </td>
                          <td className="p-2.5 text-xs">{a.registered_by || '-'}</td>
                          {user.role === 'owner' && (
                            <td className="p-2.5 text-right flex justify-end gap-1">
                              <button onClick={() => setEditingIncident({ ...a })} className="text-blue-600 hover:bg-blue-50 p-1.5 rounded"><Edit3 size={16} /></button>
                              <button onClick={() => handleDeleteIncident(a.id)} className="text-red-600 hover:bg-red-50 p-1.5 rounded"><Trash2 size={16} /></button>
                            </td>
                          )}
                        </tr>
                      ));
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 3. LIQUIDACIÓN */}
        {nominaSubView === 'liquidacion' && (() => {
          const rows = getPayrollSummaryRows();
          const totalPayrollUsd = rows.reduce((s, r) => s + r.netUsd, 0);

          return (
            <div className="space-y-4">
              <div className="flex flex-wrap justify-between items-end gap-4 bg-gray-50 p-4 rounded-lg border">
                <div className="flex flex-wrap gap-3 items-end">
                  <div>
                    <label className="block text-xs font-bold text-gray-600 mb-1">Desde</label>
                    <input type="date" className="border p-2 rounded bg-white" value={payrollDates.start} onChange={e => setPayrollDates({ ...payrollDates, start: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-600 mb-1">Hasta</label>
                    <input type="date" className="border p-2 rounded bg-white" value={payrollDates.end} onChange={e => setPayrollDates({ ...payrollDates, end: e.target.value })} />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={handlePrintPayroll} className="bg-gray-800 hover:bg-gray-900 text-white px-4 py-2 rounded font-bold flex items-center gap-2"><Printer size={16} /> Imprimir Nómina</button>
                  {user.role === 'owner' && (
                    <button onClick={handleLiquidatePayroll} disabled={processing || payrollTablesMissing} className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded font-bold flex items-center gap-2 disabled:opacity-50">
                      <CheckCircle size={16} /> Liquidar Período
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border text-sm">
                  <thead>
                    <tr className="bg-gray-100 border-b">
                      <th className="p-2.5">Empleado</th>
                      <th className="p-2.5 text-center">Asist / Ret / Falt</th>
                      <th className="p-2.5 text-right">Base ($)</th>
                      <th className="p-2.5 text-right">H. Extras</th>
                      <th className="p-2.5 text-right">Bonos (+)</th>
                      <th className="p-2.5 text-right">Deducc. (-)</th>
                      <th className="p-2.5 text-right">Neto USD</th>
                      <th className="p-2.5 text-right">Equiv. Bs</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(r => (
                      <tr key={r.emp.id} className="border-b hover:bg-gray-50">
                        <td className="p-2.5">
                          <div className="font-bold">{r.emp.name}</div>
                          <div className="text-[11px] text-gray-500 uppercase">{r.emp.role} • {r.emp.pay_frequency || 'quincenal'}</div>
                        </td>
                        <td className="p-2.5 text-center text-xs font-mono">
                          <span className="text-green-700 font-bold">{r.daysWorked}</span> / <span className="text-yellow-700 font-bold">{r.lates}</span> / <span className="text-red-600 font-bold">{r.absences}</span>
                        </td>
                        <td className="p-2.5 text-right">${r.baseSalary.toFixed(2)}</td>
                        <td className="p-2.5 text-right text-blue-700">${r.overtimePay.toFixed(2)} <span className="text-[10px] text-gray-400">({r.overtimeHours}h)</span></td>
                        <td className="p-2.5 text-right text-green-700 font-bold">+${r.bonuses.toFixed(2)}</td>
                        <td className="p-2.5 text-right text-red-600 font-bold">-${r.deductions.toFixed(2)}</td>
                        <td className="p-2.5 text-right font-bold text-lg text-gray-900">${r.netUsd.toFixed(2)}</td>
                        <td className="p-2.5 text-right font-mono text-gray-600">Bs {(r.netUsd * numericTasa).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-gray-900 text-white font-bold">
                      <td colSpan="6" className="p-3 text-right uppercase">Total Nómina del Período:</td>
                      <td className="p-3 text-right text-yellow-400 text-lg">${totalPayrollUsd.toFixed(2)}</td>
                      <td className="p-3 text-right font-mono">Bs {(totalPayrollUsd * numericTasa).toFixed(2)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          );
        })()}

        {/* 4. CONFIGURACIÓN */}
        {nominaSubView === 'config' && (
          <div className="space-y-8">
            {user.role !== 'owner' && (
              <div className="p-3 bg-blue-50 border border-blue-200 text-blue-800 rounded text-sm font-bold">
                Vista de solo lectura. Solo el Dueño puede modificar sueldos y el catálogo de sanciones/bonos.
              </div>
            )}

            <div>
              <div className="flex justify-between items-center mb-3">
                <h3 className="font-bold text-lg">1. Personal, Sueldos y Tarifa de Horas Extras</h3>
                {user.role === 'owner' && (
                  <button onClick={handleAddStaff} className="bg-green-600 text-white px-3 py-1.5 rounded text-sm font-bold flex items-center gap-1"><PlusCircle size={16} /> Nuevo Empleado</button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border text-sm">
                  <thead>
                    <tr className="bg-gray-100 border-b">
                      <th className="p-2.5">Nombre</th>
                      <th className="p-2.5">Rol</th>
                      <th className="p-2.5 text-right">Sueldo Base ($)</th>
                      <th className="p-2.5">Frecuencia</th>
                      <th className="p-2.5 text-right">Hora Extra ($)</th>
                      <th className="p-2.5">Estado</th>
                      {user.role === 'owner' && <th className="p-2.5 text-right">Acciones</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {staffList.map(s => (
                      <tr key={s.id} className="border-b hover:bg-gray-50">
                        <td className="p-2.5 font-bold">{s.name}</td>
                        <td className="p-2.5 uppercase text-xs">{s.role}</td>
                        <td className="p-2.5 text-right font-bold text-green-700">${Number(s.base_salary || 0).toFixed(2)}</td>
                        <td className="p-2.5 capitalize">{s.pay_frequency || 'quincenal'}</td>
                        <td className="p-2.5 text-right">${Number(s.overtime_rate || 0).toFixed(2)}/h</td>
                        <td className="p-2.5">
                          <span className={`text-xs px-2 py-0.5 rounded font-bold ${s.is_active === false ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                            {s.is_active === false ? 'Inactivo' : 'Activo'}
                          </span>
                        </td>
                        {user.role === 'owner' && (
                          <td className="p-2.5 text-right flex justify-end gap-1">
                            <button onClick={() => setEditingStaff({ ...s, base_salary: s.base_salary || 0, overtime_rate: s.overtime_rate || 0, pay_frequency: s.pay_frequency || 'quincenal', is_active: s.is_active !== false })} className="text-blue-600 hover:bg-blue-50 p-1.5 rounded"><Edit3 size={16} /></button>
                            <button onClick={() => handleDeleteStaff(s)} className="text-red-600 hover:bg-red-50 p-1.5 rounded"><Trash2 size={16} /></button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="border-t pt-6">
              <h3 className="font-bold text-lg mb-3">2. Catálogo Configurable de Sanciones, Deducciones y Bonos</h3>
              {user.role === 'owner' && (
                <div className="grid grid-cols-1 md:grid-cols-5 gap-3 bg-gray-50 p-4 rounded-lg border mb-4 items-end">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-gray-600 mb-1">Nombre del Concepto</label>
                    <input placeholder="Ej: Retardo >15 min, Error en comanda, Bono..." className="border p-2 rounded w-full bg-white" value={newRule.name} onChange={e => setNewRule({ ...newRule, name: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-600 mb-1">Tipo</label>
                    <select className="border p-2 rounded w-full bg-white" value={newRule.type} onChange={e => setNewRule({ ...newRule, type: e.target.value })}>
                      <option value="deduccion">Deducción (-)</option>
                      <option value="bono">Bono (+)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-600 mb-1">Modo de Cálculo</label>
                    <select className="border p-2 rounded w-full bg-white" value={newRule.calc_mode} onChange={e => setNewRule({ ...newRule, calc_mode: e.target.value })}>
                      <option value="fijo">Monto Fijo ($)</option>
                      <option value="porcentaje">% del Sueldo Base</option>
                      <option value="hora">Por Hora / Unidad ($)</option>
                      <option value="variable">Monto Variable (manual)</option>
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <label className="block text-xs font-bold text-gray-600 mb-1">Valor {newRule.calc_mode === 'porcentaje' ? '(%)' : '($)'}</label>
                      <input type="number" step="0.01" disabled={newRule.calc_mode === 'variable'} className="border p-2 rounded w-full bg-white disabled:bg-gray-200" value={newRule.calc_mode === 'variable' ? '0' : newRule.default_value} onChange={e => setNewRule({ ...newRule, default_value: e.target.value })} />
                    </div>
                    <button onClick={handleAddPayrollRule} disabled={processing || payrollTablesMissing} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded font-bold self-end h-10">+</button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {payrollRules.map(rule => (
                  <div key={rule.id} className="border p-3 rounded-lg flex justify-between items-center bg-white shadow-sm">
                    <div>
                      <div className={`font-bold ${rule.is_active === false ? 'line-through text-gray-400' : 'text-gray-800'}`}>{rule.name}</div>
                      <div className="text-xs text-gray-500 flex gap-2 mt-0.5">
                        <span className={`font-bold uppercase ${rule.type === 'bono' ? 'text-green-600' : 'text-red-600'}`}>{rule.type}</span>
                        <span>•</span>
                        <span>
                          {rule.calc_mode === 'fijo' && `Fijo: $${Number(rule.default_value).toFixed(2)}`}
                          {rule.calc_mode === 'porcentaje' && `${rule.default_value}% del sueldo base`}
                          {rule.calc_mode === 'hora' && `$${Number(rule.default_value).toFixed(2)} por hora/und`}
                          {rule.calc_mode === 'variable' && 'Monto variable'}
                        </span>
                      </div>
                    </div>
                    {user.role === 'owner' && (
                      <div className="flex items-center gap-1">
                        <button onClick={() => setEditingRule({ ...rule })} className="text-blue-600 hover:bg-blue-50 p-1.5 rounded"><Edit3 size={15} /></button>
                        <button onClick={async () => { await supabase.from('payroll_rules').update({ is_active: !rule.is_active }).eq('id', rule.id); loadNominaData(); }} className={`text-[11px] px-2 py-1 rounded font-bold ${rule.is_active !== false ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>
                          {rule.is_active !== false ? 'Off' : 'On'}
                        </button>
                        <button onClick={async () => { if (confirm('¿Eliminar regla?')) { await supabase.from('payroll_rules').delete().eq('id', rule.id); loadNominaData(); } }} className="text-red-500 hover:bg-red-50 p-1.5 rounded"><Trash2 size={15} /></button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MODALES DE EDICIÓN (SOLO OWNER) */}
      {editingAttendance && user.role === 'owner' && (
        <div className="fixed inset-0 bg-black bg-opacity-70 z-[120] flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 space-y-3">
            <h3 className="font-bold text-lg border-b pb-2">Editar Asistencia — {editingAttendance.staff_name}</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Fecha</label>
                <input type="date" className="border p-2 rounded w-full" value={editingAttendance.work_date} onChange={e => setEditingAttendance({ ...editingAttendance, work_date: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Estado</label>
                <select className="border p-2 rounded w-full bg-white" value={editingAttendance.status} onChange={e => setEditingAttendance({ ...editingAttendance, status: e.target.value })}>
                  <option value="asistio">Asistió</option><option value="retardo">Retardo</option><option value="falta">Falta</option><option value="permiso">Permiso</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Hora Entrada</label>
                <input type="time" className="border p-2 rounded w-full" value={editingAttendance.checkInTime || ''} onChange={e => setEditingAttendance({ ...editingAttendance, checkInTime: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Hora Salida</label>
                <input type="time" className="border p-2 rounded w-full" value={editingAttendance.checkOutTime || ''} onChange={e => setEditingAttendance({ ...editingAttendance, checkOutTime: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Horas Extras</label>
                <input type="number" step="0.5" min="0" className="border p-2 rounded w-full" value={editingAttendance.overtime_hours || 0} onChange={e => setEditingAttendance({ ...editingAttendance, overtime_hours: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Notas</label>
              <input className="border p-2 rounded w-full" value={editingAttendance.notes || ''} onChange={e => setEditingAttendance({ ...editingAttendance, notes: e.target.value })} />
            </div>
            <div className="flex gap-2 pt-2">
              <button onClick={handleSaveEditAttendance} disabled={processing} className="flex-1 bg-blue-600 text-white py-2 rounded font-bold">Guardar</button>
              <button onClick={() => setEditingAttendance(null)} className="flex-1 bg-gray-200 py-2 rounded font-bold">Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {editingIncident && user.role === 'owner' && (
        <div className="fixed inset-0 bg-black bg-opacity-70 z-[120] flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 space-y-3">
            <h3 className="font-bold text-lg border-b pb-2">Editar Incidencia — {editingIncident.staff_name}</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Fecha</label>
                <input type="date" className="border p-2 rounded w-full" value={editingIncident.incident_date} onChange={e => setEditingIncident({ ...editingIncident, incident_date: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Tipo</label>
                <select className="border p-2 rounded w-full bg-white" value={editingIncident.type} onChange={e => setEditingIncident({ ...editingIncident, type: e.target.value })}>
                  <option value="deduccion">Deducción</option><option value="bono">Bono</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Monto ($)</label>
                <input type="number" step="0.01" className="border p-2 rounded w-full" value={editingIncident.amount_usd} onChange={e => setEditingIncident({ ...editingIncident, amount_usd: e.target.value })} />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-sm font-bold cursor-pointer">
                  <input type="checkbox" checked={Boolean(editingIncident.is_paid)} onChange={e => setEditingIncident({ ...editingIncident, is_paid: e.target.checked })} />
                  Liquidada
                </label>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Motivo / Detalle</label>
              <input className="border p-2 rounded w-full" value={editingIncident.notes || ''} onChange={e => setEditingIncident({ ...editingIncident, notes: e.target.value })} />
            </div>
            <div className="flex gap-2 pt-2">
              <button onClick={handleSaveEditIncident} disabled={processing} className="flex-1 bg-blue-600 text-white py-2 rounded font-bold">Guardar</button>
              <button onClick={() => setEditingIncident(null)} className="flex-1 bg-gray-200 py-2 rounded font-bold">Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {editingStaff && user.role === 'owner' && (
        <div className="fixed inset-0 bg-black bg-opacity-70 z-[120] flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 space-y-3">
            <h3 className="font-bold text-lg border-b pb-2">Configurar Empleado</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-bold mb-1">Nombre</label>
                <input className="border p-2 rounded w-full" value={editingStaff.name} onChange={e => setEditingStaff({ ...editingStaff, name: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Rol</label>
                <select className="border p-2 rounded w-full bg-white" value={editingStaff.role} onChange={e => setEditingStaff({ ...editingStaff, role: e.target.value })}>
                  <option value="owner">owner</option><option value="manager">manager</option><option value="caja">caja</option><option value="mesero">mesero</option><option value="cocina">cocina</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">PIN</label>
                <input className="border p-2 rounded w-full" value={editingStaff.pin} onChange={e => setEditingStaff({ ...editingStaff, pin: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Sueldo Base ($)</label>
                <input type="number" step="0.01" className="border p-2 rounded w-full" value={editingStaff.base_salary} onChange={e => setEditingStaff({ ...editingStaff, base_salary: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Frecuencia</label>
                <select className="border p-2 rounded w-full bg-white" value={editingStaff.pay_frequency} onChange={e => setEditingStaff({ ...editingStaff, pay_frequency: e.target.value })}>
                  <option value="diario">Diario</option><option value="semanal">Semanal</option><option value="quincenal">Quincenal</option><option value="mensual">Mensual</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Tarifa Hora Extra ($)</label>
                <input type="number" step="0.01" className="border p-2 rounded w-full" value={editingStaff.overtime_rate} onChange={e => setEditingStaff({ ...editingStaff, overtime_rate: e.target.value })} />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-sm font-bold cursor-pointer">
                  <input type="checkbox" checked={editingStaff.is_active !== false} onChange={e => setEditingStaff({ ...editingStaff, is_active: e.target.checked })} />
                  Activo
                </label>
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button onClick={handleSaveEditStaff} disabled={processing} className="flex-1 bg-blue-600 text-white py-2 rounded font-bold">Guardar</button>
              <button onClick={() => setEditingStaff(null)} className="flex-1 bg-gray-200 py-2 rounded font-bold">Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {editingRule && user.role === 'owner' && (
        <div className="fixed inset-0 bg-black bg-opacity-70 z-[120] flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 space-y-3">
            <h3 className="font-bold text-lg border-b pb-2">Editar Concepto / Regla</h3>
            <div>
              <label className="block text-xs font-bold mb-1">Nombre</label>
              <input className="border p-2 rounded w-full" value={editingRule.name} onChange={e => setEditingRule({ ...editingRule, name: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Tipo</label>
                <select className="border p-2 rounded w-full bg-white" value={editingRule.type} onChange={e => setEditingRule({ ...editingRule, type: e.target.value })}>
                  <option value="deduccion">Deducción (-)</option><option value="bono">Bono (+)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Modo</label>
                <select className="border p-2 rounded w-full bg-white" value={editingRule.calc_mode} onChange={e => setEditingRule({ ...editingRule, calc_mode: e.target.value })}>
                  <option value="fijo">Fijo ($)</option><option value="porcentaje">% Sueldo</option><option value="hora">Por Hora/Und ($)</option><option value="variable">Variable</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Valor por Defecto</label>
              <input type="number" step="0.01" disabled={editingRule.calc_mode === 'variable'} className="border p-2 rounded w-full disabled:bg-gray-200" value={editingRule.calc_mode === 'variable' ? '0' : editingRule.default_value} onChange={e => setEditingRule({ ...editingRule, default_value: e.target.value })} />
            </div>
            <div className="flex gap-2 pt-2">
              <button onClick={handleSaveEditRule} disabled={processing} className="flex-1 bg-blue-600 text-white py-2 rounded font-bold">Guardar</button>
              <button onClick={() => setEditingRule(null)} className="flex-1 bg-gray-200 py-2 rounded font-bold">Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {/* HOJA IMPRIMIBLE DE NÓMINA */}
      {payrollPrintData && (
        <div id="nomina-impresion" className="p-8 font-sans bg-white relative">
          <div className="no-print absolute top-0 right-0 p-4 flex gap-2">
            <button onClick={() => window.print()} className="bg-blue-600 text-white px-4 py-2 rounded font-bold">Imprimir</button>
            <button onClick={() => setPayrollPrintData(null)} className="bg-red-600 text-white px-4 py-2 rounded font-bold">Cerrar</button>
          </div>
          <div className="border-b-2 border-black pb-4 mb-6 flex justify-between mt-8">
            <div>
              <h1 className="text-3xl font-bold">REPORTE DE NÓMINA</h1>
              <p className="text-gray-600">DK FOOD HOUSE - Control de Personal</p>
              <p className="text-sm font-bold mt-2 bg-yellow-100 inline-block px-2 border border-yellow-300">Tasa: {payrollPrintData.tasa_calculo} Bs/$</p>
            </div>
            <div className="text-right text-sm">
              <p><strong>Período:</strong> {payrollPrintData.start} al {payrollPrintData.end}</p>
              <p><strong>Generado:</strong> {payrollPrintData.generated_at}</p>
              <p><strong>Por:</strong> {payrollPrintData.generated_by}</p>
            </div>
          </div>
          <table className="w-full text-xs border mb-6">
            <thead className="bg-gray-200">
              <tr>
                <th className="p-2 text-left">Empleado</th>
                <th className="p-2 text-center">Asist / Ret / Falt</th>
                <th className="p-2 text-right">Base ($)</th>
                <th className="p-2 text-right">H. Extras</th>
                <th className="p-2 text-right">Bonos</th>
                <th className="p-2 text-right">Deducciones</th>
                <th className="p-2 text-right">Neto USD</th>
                <th className="p-2 text-right">Equiv. Bs</th>
                <th className="p-2 text-center">Firma</th>
              </tr>
            </thead>
            <tbody>
              {payrollPrintData.rows.map(r => (
                <tr key={r.emp.id} className="border-b">
                  <td className="p-2 font-bold">{r.emp.name} <span className="font-normal text-gray-500">({r.emp.role})</span></td>
                  <td className="p-2 text-center">{r.daysWorked} / {r.lates} / {r.absences}</td>
                  <td className="p-2 text-right">${r.baseSalary.toFixed(2)}</td>
                  <td className="p-2 text-right">${r.overtimePay.toFixed(2)} ({r.overtimeHours}h)</td>
                  <td className="p-2 text-right">+${r.bonuses.toFixed(2)}</td>
                  <td className="p-2 text-right">-${r.deductions.toFixed(2)}</td>
                  <td className="p-2 text-right font-bold">${r.netUsd.toFixed(2)}</td>
                  <td className="p-2 text-right">Bs {(r.netUsd * payrollPrintData.tasa_calculo).toFixed(2)}</td>
                  <td className="p-2 text-center">___________</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-gray-100 font-bold text-sm">
                <td colSpan="6" className="p-2 text-right">TOTAL A PAGAR:</td>
                <td className="p-2 text-right">${payrollPrintData.totalUsd.toFixed(2)}</td>
                <td className="p-2 text-right">Bs {(payrollPrintData.totalUsd * payrollPrintData.tasa_calculo).toFixed(2)}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  );
}
