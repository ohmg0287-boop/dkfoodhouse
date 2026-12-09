// @ts-nocheck
import React, { useState, useEffect, useRef } from 'react';
import { createClient } from '@supabase/supabase-js';
import { ShoppingCart, LayoutDashboard, DollarSign, Users, Package, Trash2, Printer, LogOut, Edit3, TrendingDown, TrendingUp, PlusCircle, Save, FileText, Search, XCircle, Lock, Unlock, Calendar, Eye, Bike, Coins, CreditCard, Layers, Plus, Minus, Clock, AlertTriangle, ClipboardList } from 'lucide-react';
import MermasModule from './MermasModule';
import NominaModule, { ClockModal } from './NominaModule';

// --- CONEXIÓN ---
const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);

export default function DondeManoloApp() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('login');
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [showVersionAlert, setShowVersionAlert] = useState(true);
  const [showClockModal, setShowClockModal] = useState(false);
  const [nominaInitialTab, setNominaInitialTab] = useState('asistencia');

  // --- ESTADO DE SESIÓN ---
  const [currentSession, setCurrentSession] = useState(null); 
  const [sessionHistory, setSessionHistory] = useState([]);
  const [tasa, setTasa] = useState(() => {
    const saved = localStorage.getItem('tasa_bcv');
    return saved ? parseFloat(saved) : 0;
  });

  // Datos Generales
  const [products, setProducts] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [recipes, setRecipes] = useState({});
  const [combos, setCombos] = useState({});
  const [comboTableMissing, setComboTableMissing] = useState(false);
  const [orders, setOrders] = useState([]); 
  const [expenses, setExpenses] = useState([]); 
  const [staffList, setStaffList] = useState([]);
  const [paymentMethods, setPaymentMethods] = useState([]); 
  const [newPayMethod, setNewPayMethod] = useState({ name: '', currency: 'USD' });

  // Editor de Inventario / Recetas / Combos
  const [invSubView, setInvSubView] = useState('platos'); // INICIA EN PLATOS POR DEFECTO
  const [selectedProductRecipe, setSelectedProductRecipe] = useState('');
  const [newRecipeEntry, setNewRecipeEntry] = useState({ ingredientId: '', quantity: '' });
  const [selectedCombo, setSelectedCombo] = useState('');
  const [newComboEntry, setNewComboEntry] = useState({ productName: '', quantity: '1' });

  // Operativo
  const [cart, setCart] = useState([]);
  const [menuSearch, setMenuSearch] = useState('');
  const [menuFilter, setMenuFilter] = useState('todos'); // todos | platos | combos
  const [serviceInfo, setServiceInfo] = useState({ type: 'Mesa', val: '' });
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [lastOrderTicket, setLastOrderTicket] = useState(null);
  const [ticketType, setTicketType] = useState('full'); 
  const [closingData, setClosingData] = useState(null);

  // Reporte Global
  const [globalReportDates, setGlobalReportDates] = useState({ start: '', end: '' });

  // Caja
  const [cajaTab, setCajaTab] = useState('activas'); 
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('');
  const [currentPayments, setCurrentPayments] = useState([]);
  const [isEditingOrder, setIsEditingOrder] = useState(false); 
  const [itemSearch, setItemSearch] = useState('');
  const [editAddQty, setEditAddQty] = useState('1');
  const [editAddNote, setEditAddNote] = useState('');

  // Gastos
  const [newExpense, setNewExpense] = useState({ desc: '', amount: '', category: 'Otros', isStock: false, ingredientId: '', quantity: '' });

  const fetchOrdersRef = useRef();
  useEffect(() => {
      fetchOrdersRef.current = fetchOrders;
  });
  
  useEffect(() => {
    const timer = setTimeout(() => setShowVersionAlert(false), 3000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (user) {
      loadData();
      if (['cocina', 'caja', 'owner', 'manager', 'mesero'].includes(user.role)) {
        const i = setInterval(() => { if (fetchOrdersRef.current) fetchOrdersRef.current(); }, 5000); 
        return () => clearInterval(i);
      }
    }
  }, [user]);

  useEffect(() => {
      if (view === 'reportes') loadHistory();
  }, [view]);

  // --- AUXILIAR DE INVENTARIO (SOPORTA RECETAS Y COMBOS) ---
  const addIngredientsUsage = (usageMap, productName, qty = 1, visited = new Set()) => {
      if (!productName || visited.has(productName)) return;
      const nextVisited = new Set(visited);
      nextVisited.add(productName);

      const comboComponents = combos[productName];
      if (comboComponents && comboComponents.length > 0) {
          comboComponents.forEach(cItem => {
              addIngredientsUsage(usageMap, cItem.product_name, cItem.quantity * qty, nextVisited);
          });
      }

      const productRecipe = recipes[productName];
      if (productRecipe && productRecipe.length > 0) {
          productRecipe.forEach(rItem => {
              usageMap[rItem.ingredientId] = (usageMap[rItem.ingredientId] || 0) + (rItem.quantity * qty);
          });
      }
  };

  // --- CARGA DE DATOS ---
  const fetchRate = async () => {
    const { data } = await supabase.from('settings').select('value').eq('key', 'tasa').maybeSingle();
    if (data?.value?.usd) { setTasa(data.value.usd); localStorage.setItem('tasa_bcv', data.value.usd); }
  };

  const loadData = async () => {
    setLoading(true);
    await fetchRate();
    const { data: sessionData } = await supabase.from('cash_sessions').select('*').eq('status', 'open').maybeSingle();
    setCurrentSession(sessionData || null);

    const pm = await supabase.from('payment_methods').select('*').order('name');
    if (pm.data) {
        setPaymentMethods(pm.data);
        const activeMethod = pm.data.find(m => m.is_active);
        if (activeMethod && !payMethod) setPayMethod(activeMethod.name);
    }

    const p = await supabase.from('products').select('*').order('name');
    const i = await supabase.from('ingredients').select('*').order('name');
    const r = await supabase.from('recipes').select('*');
    const c = await supabase.from('combo_items').select('*');
    
    const recipesMap = {};
    if (r.data) {
        r.data.forEach(row => {
            if (!recipesMap[row.product_name]) recipesMap[row.product_name] = [];
            recipesMap[row.product_name].push({ id: row.id, ingredientId: row.ingredient_id, quantity: parseFloat(row.quantity) });
        });
    }
    setRecipes(recipesMap);

    const combosMap = {};
    if (c.error) {
        setComboTableMissing(true);
    } else {
        setComboTableMissing(false);
        (c.data || []).forEach(row => {
            if (!combosMap[row.combo_name]) combosMap[row.combo_name] = [];
            combosMap[row.combo_name].push({ id: row.id, product_name: row.product_name, quantity: parseFloat(row.quantity) });
        });
    }
    setCombos(combosMap);

    if (sessionData) {
        const o = await supabase.from('orders')
            .select('*, order_items(*), payments(*)')
            .or(`session_id.eq.${sessionData.id},status.eq.credito`)
            .order('created_at', { ascending: false });
        
        const e = await supabase.from('expenses').select('*').eq('session_id', sessionData.id).order('created_at', { ascending: false });
        if (o.data) setOrders(o.data);
        if (e.data) setExpenses(e.data);
    } else {
        setOrders([]); setExpenses([]);
    }

    if (user && user.role === 'owner') {
        const s = await supabase.from('staff').select('*').order('name');
        if (s.data) setStaffList(s.data);
    }
    
    if (p.data) setProducts(p.data);
    if (i.data) setIngredients(i.data);
    setLoading(false);
  };

  const loadHistory = async () => {
      const { data } = await supabase.from('cash_sessions').select('*').eq('status', 'closed').order('closed_at', { ascending: false }).limit(20);
      if (data) setSessionHistory(data);
  };

  const fetchOrders = async () => {
    if (!currentSession) return;
    const { data } = await supabase.from('orders')
        .select('*, order_items(*), payments(*)')
        .or(`session_id.eq.${currentSession.id},status.eq.credito`)
        .order('created_at', { ascending: false });
    if (data) setOrders(data);
    if (selectedOrder) {
        const updated = data?.find(o => o.id === selectedOrder.id);
        if (updated) setSelectedOrder(updated);
    }
  };

  // --- GESTIÓN DE SESIÓN ---
  const handleOpenSession = async () => {
      const base = prompt("Ingrese Monto Base en Caja ($ Efectivo):", "0");
      if (base === null) return;
      setLoading(true);
      const { error } = await supabase.from('cash_sessions').insert([{ opened_by: user.name, base_amount: parseFloat(base), status: 'open' }]);
      if (error) alert("Error: " + error.message); else { alert("¡Caja Abierta!"); loadData(); }
      setLoading(false);
  };

  // --- GENERAR REPORTE ---
  const generateReportData = async (session, isHistorical = false) => {
      setLoading(true);
      
      const o = await supabase.from('orders').select('*, order_items(*)').eq('session_id', session.id);
      const e = await supabase.from('expenses').select('*').eq('session_id', session.id);
      const w = await supabase.from('inventory_waste').select('*').eq('session_id', String(session.id)).order('created_at', { ascending: false });
      let p = await supabase.from('payments').select('*, orders(info, order_items(*))').eq('session_id', session.id);
      if (p.error) {
          p = await supabase.from('payments').select('*, orders(info)').eq('session_id', session.id);
      }
      
      const sessionOrders = o.data || [];
      const sessionExpenses = e.data || [];
      const sessionWaste = w.error ? [] : (w.data || []);
      const allPayments = p.data || [];

      const missingOrderIds = [...new Set(
          allPayments
              .filter(pay => pay.order_id && !(pay.orders?.order_items?.length > 0) && !sessionOrders.some(ord => ord.id === pay.order_id))
              .map(pay => pay.order_id)
      )];
      let extraOrderItems = [];
      if (missingOrderIds.length > 0) {
          const { data: extraItemsData } = await supabase.from('order_items').select('*').in('order_id', missingOrderIds);
          extraOrderItems = extraItemsData || [];
      }

      const totalVentasDespachadas = sessionOrders.reduce((sum, o) => sum + o.total_usd, 0);
      const dineroCobrado = allPayments.reduce((sum, pay) => sum + pay.amount_usd, 0);
      
      const breakdown = allPayments.reduce((acc, curr) => {
          acc[curr.method] = (acc[curr.method] || 0) + curr.amount_usd;
          return acc;
      }, {});
      
      const expensesTotal = sessionExpenses.reduce((sum, exp) => sum + exp.amount, 0);
      const cashInUsd = (breakdown['$ Efectivo'] || 0) + parseFloat(session.base_amount);
      const cashInBs = allPayments.filter(pay => pay.method === 'Bs Efectivo').reduce((s, pay) => s + pay.amount_bs, 0);

      const productCount = {};
      sessionOrders.forEach(ord => {
          ord.order_items.forEach(item => { productCount[item.product_name] = (productCount[item.product_name] || 0) + item.quantity; });
      });
      
      const inventoryUsageById = {};
      for (const [prodName, qty] of Object.entries(productCount)) {
          addIngredientsUsage(inventoryUsageById, prodName, qty);
      }
      const inventoryUsage = {};
      for (const [ingId, qty] of Object.entries(inventoryUsageById)) {
          const ing = ingredients.find(i => String(i.id) === String(ingId));
          if (ing) inventoryUsage[ing.name] = (inventoryUsage[ing.name] || 0) + qty;
      }

      const report = {
          isGlobal: false,
          id: session.id,
          tasa_calculo: tasa,
          opened_at: new Date(session.opened_at).toLocaleString(),
          closed_at: session.closed_at ? new Date(session.closed_at).toLocaleString() : 'EN CURSO',
          opened_by: session.opened_by,
          closed_by: session.closed_by || 'N/A',
          base: session.base_amount,
          sales: dineroCobrado, 
          ventas_teoricas: totalVentasDespachadas,
          expenses: expensesTotal,
          net: dineroCobrado - expensesTotal,
          breakdown, cashInUsd, cashInBs, productCount, inventoryUsage, 
          sessionExpenses,
          sessionWaste,
          allPayments: allPayments.map(pay => {
              const matchedOrder = sessionOrders.find(ord => ord.id === pay.order_id);
              const itemsDetalle = pay.orders?.order_items?.length > 0
                  ? pay.orders.order_items
                  : (matchedOrder?.order_items?.length > 0
                      ? matchedOrder.order_items
                      : extraOrderItems.filter(item => item.order_id === pay.order_id));
              return { 
                  ...pay, 
                  client_info: pay.orders?.info || matchedOrder?.info || 'Cliente/Abono',
                  items_detalle: itemsDetalle
              };
          })
      };

      setLastOrderTicket(null);
      setClosingData(report);
      setLoading(false);
      setTimeout(() => window.print(), 500);
  };

  const handleGenerateGlobalReport = async () => {
      if (!globalReportDates.start || !globalReportDates.end) return alert("Fechas requeridas");
      setLoading(true);

      const start = new Date(globalReportDates.start).toISOString();
      const end = new Date(globalReportDates.end);
      end.setHours(23, 59, 59, 999);
      const endIso = end.toISOString();
      
      const { data: sessions } = await supabase.from('cash_sessions').select('*').eq('status', 'closed').gte('closed_at', start).lte('closed_at', endIso);
      if (!sessions || sessions.length === 0) { alert("No hay turnos."); setLoading(false); return; }
      
      const sessionIds = sessions.map(s => s.id);
      const { data: allOrders } = await supabase.from('orders').select('*, order_items(*)').in('session_id', sessionIds);
      const { data: allExpenses } = await supabase.from('expenses').select('*').in('session_id', sessionIds);
      const { data: allPayments } = await supabase.from('payments').select('*').in('session_id', sessionIds);
      const wasteQuery = await supabase.from('inventory_waste').select('*').gte('created_at', start).lte('created_at', endIso).order('created_at', { ascending: false });

      const dineroCobrado = (allPayments || []).reduce((sum, p) => sum + p.amount_usd, 0);
      const totalExpenses = (allExpenses || []).reduce((sum, e) => sum + e.amount, 0);
      const net = dineroCobrado - totalExpenses;
      
      const breakdown = (allPayments || []).reduce((acc, curr) => {
          acc[curr.method] = (acc[curr.method] || 0) + curr.amount_usd;
          return acc;
      }, {});
      
      const productCount = {};
      (allOrders || []).forEach(o => { o.order_items.forEach(item => { productCount[item.product_name] = (productCount[item.product_name] || 0) + item.quantity; }); });
      
      const inventoryUsageById = {};
      for (const [prodName, qty] of Object.entries(productCount)) {
          addIngredientsUsage(inventoryUsageById, prodName, qty);
      }
      const inventoryUsage = {};
      for (const [ingId, qty] of Object.entries(inventoryUsageById)) {
          const ing = ingredients.find(i => String(i.id) === String(ingId));
          if (ing) inventoryUsage[ing.name] = (inventoryUsage[ing.name] || 0) + qty;
      }

      const report = {
          isGlobal: true,
          startDate: globalReportDates.start,
          endDate: globalReportDates.end,
          sessionsCount: sessions.length,
          sales: dineroCobrado,
          expenses: totalExpenses,
          net,
          breakdown,
          productCount,
          inventoryUsage,
          expensesList: allExpenses || [],
          wasteList: wasteQuery.error ? [] : (wasteQuery.data || [])
      };
      setLastOrderTicket(null);
      setClosingData(report);
      setLoading(false);
      setTimeout(() => window.print(), 500);
  };

  const handleCloseSession = async () => {
      if (!confirm("¿CERRAR LA CAJA Y GENERAR REPORTE FINAL?")) return;
      const closedAt = new Date().toISOString();
      await supabase.from('cash_sessions').update({ status: 'closed', closed_at: closedAt, closed_by: user.name }).eq('id', currentSession.id);
      await generateReportData({ ...currentSession, status: 'closed', closed_at: closedAt, closed_by: user.name }, false); 
      setCurrentSession(null);
  };

  const sendOrder = async () => {
    if (!currentSession) return alert("CAJA CERRADA");
    if (processing || cart.length === 0 || !serviceInfo.val) return alert("Falta info");
    setProcessing(true); setLoading(true);
    try {
        const total = cart.reduce((sum, item) => sum + (item.price_usd * (item.quantity || 1)), 0);
        const { data: order, error } = await supabase.from('orders').insert([{ total_usd: total, service_type: serviceInfo.type, info: serviceInfo.val, created_by: user.name, status: 'pendiente', session_id: currentSession.id }]).select().single();
        if (error) throw error;
        const items = cart.map(i => ({ order_id: order.id, product_name: i.name, quantity: i.quantity || 1, price_at_time: i.price_usd, notes: i.notes || '' }));
        await supabase.from('order_items').insert(items);
        
        const inventoryUsage = {};
        for (let item of cart) {
            addIngredientsUsage(inventoryUsage, item.name, item.quantity || 1);
        }
        for (const [ingId, qtyDeduct] of Object.entries(inventoryUsage)) {
            const { data: freshData } = await supabase.from('ingredients').select('stock').eq('id', ingId).single();
            if (freshData) { await supabase.from('ingredients').update({ stock: parseFloat(freshData.stock) - qtyDeduct }).eq('id', ingId); }
        }
        setClosingData(null); setTicketType('full'); setLastOrderTicket({ ...order, items: items }); 
        setCart([]); setServiceInfo({ type: 'Mesa', val: '' }); loadData();
        if(confirm("¿Imprimir Ticket de Comanda?")) { setTimeout(() => window.print(), 500); }
    } catch (e) { alert("Error: " + e.message); } finally { setProcessing(false); setLoading(false); }
  };

  const handleAddExtraToOrder = async (type) => {
      const amount = prompt(`Monto del ${type} ($):`);
      if (!amount || isNaN(amount)) return;
      setProcessing(true);
      try {
          await supabase.from('order_items').insert([{ order_id: selectedOrder.id, product_name: type.toUpperCase(), quantity: 1, price_at_time: parseFloat(amount), notes: 'CARGO ADICIONAL' }]);
          await supabase.from('orders').update({ total_usd: selectedOrder.total_usd + parseFloat(amount) }).eq('id', selectedOrder.id);
          fetchOrders(); 
      } catch (e) { alert("Error: " + e.message); } finally { setProcessing(false); }
  };

  const handlePayment = async () => {
    if (!currentSession) return alert("Caja Cerrada");
    if (processing) return;
    
    const previouslyPaid = selectedOrder.payments?.reduce((s, p) => s + p.amount_usd, 0) || 0;
    const totalPaidNow = currentPayments.reduce((s, p) => s + p.amount_usd, 0);
    const remaining = selectedOrder.total_usd - previouslyPaid - totalPaidNow;

    if (remaining > 0.05 && selectedOrder.status !== 'credito') {
        if (!confirm(`Faltan $${remaining.toFixed(2)}. ¿Deseas registrar este pago como un ABONO PARCIAL (Cuenta por cobrar)?`)) return;
    }

    setProcessing(true); setLoading(true);
    try {
        const paymentsToSave = currentPayments.map(p => ({ 
            order_id: selectedOrder.id, method: p.method, amount_usd: p.amount_usd, amount_bs: p.amount_bs, 
            rate_used: tasa, cashier: user.name, 
            session_id: currentSession.id
        }));
        
        if (paymentsToSave.length > 0) {
            await supabase.from('payments').insert(paymentsToSave);
        }

        const newStatus = remaining <= 0.05 ? 'pagado' : 'credito';
        await supabase.from('orders').update({ status: newStatus }).eq('id', selectedOrder.id);
        
        alert("Transacción Registrada ✅"); setSelectedOrder(null); setCurrentPayments([]); fetchOrders();
    } catch (e) { alert("Error: " + e.message); } finally { setProcessing(false); setLoading(false); }
  };

  const handleSendToCredit = async () => {
      if (!confirm("¿Enviar esta orden a Cuentas por Cobrar (Crédito)? El cliente no pagará nada en este momento.")) return;
      await supabase.from('orders').update({ status: 'credito' }).eq('id', selectedOrder.id);
      setSelectedOrder(null); fetchOrders();
  };

  const handleDeleteOrder = async (orderId) => {
      if (user.role !== 'owner') return alert("Solo Dueño");
      if (!confirm("PELIGRO: ¿Eliminar orden? Se devolverá el inventario.")) return;
      setLoading(true);
      try {
          const { data: items } = await supabase.from('order_items').select('*').eq('order_id', orderId);
          if (items) {
              const inventoryToReturn = {};
              for (let item of items) {
                  addIngredientsUsage(inventoryToReturn, item.product_name, item.quantity || 1);
              }
              for (const [ingId, qtyReturn] of Object.entries(inventoryToReturn)) {
                  const { data: freshData } = await supabase.from('ingredients').select('stock').eq('id', ingId).single();
                  if (freshData) { await supabase.from('ingredients').update({ stock: parseFloat(freshData.stock) + qtyReturn }).eq('id', ingId); }
              }
          }
          await supabase.from('payments').delete().eq('order_id', orderId);
          await supabase.from('order_items').delete().eq('order_id', orderId);
          await supabase.from('orders').delete().eq('id', orderId);
          alert("Eliminada"); setSelectedOrder(null); fetchOrders();
      } catch (e) { alert("Error: " + e.message); } finally { setLoading(false); }
  };

  const registerExpenseTransaction = async () => {
    if (!currentSession) return alert("Caja Cerrada");
    if (!newExpense.desc || !newExpense.amount) return alert("Faltan datos");
    setLoading(true);
    await supabase.from('expenses').insert([{ description: newExpense.desc, amount: parseFloat(newExpense.amount), category: newExpense.isStock ? 'Compra Inventario' : newExpense.category, registered_by: user.name, session_id: currentSession.id }]);
    if (newExpense.isStock && newExpense.ingredientId && newExpense.quantity) {
        const { data: freshData } = await supabase.from('ingredients').select('stock').eq('id', newExpense.ingredientId).single();
        if (freshData) { await supabase.from('ingredients').update({ stock: parseFloat(freshData.stock) + parseFloat(newExpense.quantity) }).eq('id', newExpense.ingredientId); }
    }
    setNewExpense({ desc: '', amount: '', category: 'Otros', isStock: false, ingredientId: '', quantity: '' });
    loadData(); setLoading(false);
  };

  const handleStaff = async (action, staffData) => {
    if (user.role !== 'owner') return alert("Solo Dueño");
    if (action === 'add') {
        const pin = prompt("PIN:");
        if (!pin || !staffData.name) return;
        await supabase.from('staff').insert([{ name: staffData.name, role: staffData.role, pin }]);
    } else if (action === 'delete') {
        if (confirm("¿Eliminar?")) await supabase.from('staff').delete().eq('id', staffData.id);
    } else if (action === 'updatePin') {
        const newPin = prompt("Nuevo PIN:");
        if (newPin) await supabase.from('staff').update({ pin: newPin }).eq('id', staffData.id);
    }
    loadData();
  };

  // --- FUNCIONES DE PLATOS ---
  const handleAddProduct = async () => {
      const n = prompt("Nombre del Plato:");
      if (n) {
          const p = prompt("Precio ($):");
          if (p && !isNaN(p)) {
              setLoading(true);
              await supabase.from('products').insert([{ name: n, price_usd: parseFloat(p) }]);
              loadData();
              setLoading(false);
          }
      }
  };

  const handleDeleteProduct = async (id) => {
      if (user.role !== 'owner') return;
      if (!confirm("¿Eliminar plato?")) return;
      setLoading(true);
      const target = products.find(p => p.id === id);
      if (target && !comboTableMissing) {
          await supabase.from('combo_items').delete().eq('combo_name', target.name);
      }
      await supabase.from('products').delete().eq('id', id);
      if (target && selectedCombo === target.name) setSelectedCombo('');
      loadData();
      setLoading(false);
  };

  // --- FUNCIONES DE COMBOS ---
  const handleCreateCombo = async () => {
      if (comboTableMissing) return alert("Primero ejecuta el script SQL de la tabla combo_items en Supabase.");
      const n = prompt("Nombre del Combo (Ej: Combo Familiar DK):");
      if (!n || !n.trim()) return;
      const p = prompt("Precio del Combo ($):");
      if (!p || isNaN(p)) return;
      setLoading(true);
      const { error } = await supabase.from('products').insert([{ name: n.trim(), price_usd: parseFloat(p) }]);
      if (error) {
          alert("Error al crear combo: " + error.message);
      } else {
          setSelectedCombo(n.trim());
          await loadData();
      }
      setLoading(false);
  };

  const handleAddItemToCombo = async () => {
      if (!selectedCombo || !newComboEntry.productName) return;
      const qty = parseFloat(newComboEntry.quantity);
      if (!qty || qty <= 0) return alert("Cantidad inválida");
      setLoading(true);
      const { error } = await supabase.from('combo_items').insert([{
          combo_name: selectedCombo,
          product_name: newComboEntry.productName,
          quantity: qty
      }]);
      if (error) alert("Error: " + error.message);
      else {
          setNewComboEntry({ productName: '', quantity: '1' });
          await loadData();
      }
      setLoading(false);
  };

  const handleRemoveComboItem = async (id) => {
      if (!confirm("¿Quitar este plato del combo?")) return;
      setLoading(true);
      await supabase.from('combo_items').delete().eq('id', id);
      await loadData();
      setLoading(false);
  };

  const handleDeleteComboComplete = async (comboName) => {
      if (user.role !== 'owner') return;
      if (!confirm(`¿Eliminar el combo "${comboName}" del menú?`)) return;
      setLoading(true);
      await supabase.from('combo_items').delete().eq('combo_name', comboName);
      await supabase.from('products').delete().eq('name', comboName);
      if (selectedCombo === comboName) setSelectedCombo('');
      await loadData();
      setLoading(false);
  };

  // --- FUNCIONES DE INSUMOS Y RECETAS ---
  const handleAddIngredient = async () => { const n = prompt("Nombre:"); if(n) { const u = prompt("Unidad:"); await supabase.from('ingredients').insert([{ name:n, unit:u, stock: 0 }]); loadData(); }};
  const handleDeleteIngredient = async (id) => { if (user.role !== 'owner') return; if (!confirm("¿Eliminar insumo?")) return; setLoading(true); await supabase.from('ingredients').delete().eq('id', id); loadData(); setLoading(false); };
  const handleAddIngredientToRecipe = async () => { if (!selectedProductRecipe || !newRecipeEntry.ingredientId) return; setLoading(true); await supabase.from('recipes').insert([{ product_name: selectedProductRecipe, ingredient_id: newRecipeEntry.ingredientId, quantity: parseFloat(newRecipeEntry.quantity) }]); setNewRecipeEntry({ ingredientId: '', quantity: '' }); loadData(); setLoading(false); };
  const handleRemoveRecipeItem = async (id) => { if (confirm("¿Eliminar?")) { setLoading(true); await supabase.from('recipes').delete().eq('id', id); loadData(); setLoading(false); }};
  
  const login = async (pin) => {
    const { data, error } = await supabase.from('staff').select('*').eq('pin', pin).maybeSingle();
    if (error || !data) { alert("PIN Incorrecto"); return; }
    if (data.is_active === false) { alert("Usuario inactivo."); return; }
    setUser(data);
    if (['owner', 'manager'].includes(data.role)) setView('dashboard');
    else if (data.role === 'caja') setView('caja'); else if (data.role === 'mesero') setView('pedidos'); else if (data.role === 'cocina') setView('cocina');
  };

  const handleAddItemToOrder = async (product) => { 
      if (!selectedOrder || processing) return;
      const qty = Math.max(1, parseInt(editAddQty) || 1);
      const noteText = editAddNote.trim() ? `ANEXO: ${editAddNote.trim()}` : 'ANEXO';
      if (!confirm(`¿Agregar ${qty} x ${product.name}?`)) return;
      setProcessing(true); setLoading(true);
      try {
          await supabase.from('order_items').insert([{ order_id: selectedOrder.id, product_name: product.name, quantity: qty, price_at_time: product.price_usd, notes: noteText }]);
          await supabase.from('orders').update({ total_usd: selectedOrder.total_usd + (product.price_usd * qty), status: selectedOrder.status === 'credito' ? 'credito' : 'pendiente' }).eq('id', selectedOrder.id);
          const inventoryUsage = {};
          addIngredientsUsage(inventoryUsage, product.name, qty);
          for (const [ingId, qtyDeduct] of Object.entries(inventoryUsage)) { 
              const { data: freshData } = await supabase.from('ingredients').select('stock').eq('id', ingId).single();
              if (freshData) { await supabase.from('ingredients').update({ stock: parseFloat(freshData.stock) - qtyDeduct }).eq('id', ingId); }
          }
          setEditAddQty('1');
          setEditAddNote('');
          alert("Agregado");
          if(confirm("¿Imprimir Ticket?")) { setClosingData(null); setTicketType('anexo'); setLastOrderTicket({ ...selectedOrder, items: [{ product_name: product.name, quantity: qty, notes: noteText }] }); setTimeout(() => window.print(), 500); }
          fetchOrders();
      } catch (e) { alert("Error: " + e.message); } finally { setProcessing(false); setLoading(false); }
  };

  const handleRemoveItemFromOrder = async (item) => { 
      if (processing || !confirm(`¿Eliminar ${item.quantity || 1} x ${item.product_name}?`)) return;
      setProcessing(true); setLoading(true);
      try {
        const itemQty = item.quantity || 1;
        await supabase.from('order_items').delete().eq('id', item.id);
        await supabase.from('orders').update({ total_usd: Math.max(0, selectedOrder.total_usd - (item.price_at_time * itemQty)) }).eq('id', selectedOrder.id);
        const inventoryToReturn = {};
        addIngredientsUsage(inventoryToReturn, item.product_name, itemQty);
        for (const [ingId, qtyReturn] of Object.entries(inventoryToReturn)) { 
            const { data: freshData } = await supabase.from('ingredients').select('stock').eq('id', ingId).single();
            if (freshData) { await supabase.from('ingredients').update({ stock: parseFloat(freshData.stock) + qtyReturn }).eq('id', ingId); }
        }
        fetchOrders();
      } catch (e) { alert("Error: " + e.message); } finally { setProcessing(false); setLoading(false); }
  };

  // --- FUNCIONES DEL CARRITO (COMANDA CON CANTIDADES Y DETALLES) ---
  const addToCart = (product) => {
      setCart(prev => {
          const existingIdx = prev.findIndex(item => item.id === product.id && (!item.notes || item.notes.trim() === ''));
          if (existingIdx !== -1) {
              return prev.map((item, idx) => idx === existingIdx ? { ...item, quantity: (item.quantity || 1) + 1 } : item);
          }
          return [...prev, { ...product, quantity: 1, notes: '', tempId: Date.now() + Math.random() }];
      });
  };
  const duplicateCartItem = (item) => {
      setCart(prev => {
          const idx = prev.findIndex(c => c.tempId === item.tempId);
          const newEntry = { id: item.id, name: item.name, price_usd: item.price_usd, quantity: 1, notes: '', tempId: Date.now() + Math.random() };
          if (idx === -1) return [...prev, newEntry];
          const copy = [...prev];
          copy.splice(idx + 1, 0, newEntry);
          return copy;
      });
  };
  const updateCartQuantity = (tempId, newQty) => {
      const parsed = Math.max(1, parseInt(newQty) || 1);
      setCart(prev => prev.map(item => item.tempId === tempId ? { ...item, quantity: parsed } : item));
  };
  const removeFromCart = (tempId) => setCart(prev => prev.filter(item => item.tempId !== tempId));
  const updateCartNote = (tempId, note) => setCart(prev => prev.map(item => item.tempId === tempId ? { ...item, notes: note } : item));

  const isComboProduct = (productName) => Boolean(combos[productName] && combos[productName].length > 0);
  const cartTotalUsd = cart.reduce((sum, item) => sum + (item.price_usd * (item.quantity || 1)), 0);
  const cartTotalItems = cart.reduce((sum, item) => sum + (item.quantity || 1), 0);
  
  if (!user) return (
    <div className="min-h-screen bg-gray-900 flex flex-col items-center justify-center text-white px-4">
      <h1 className="text-4xl font-bold mb-8 text-yellow-500">DK FOOD HOUSE</h1>
      <div className="grid grid-cols-2 gap-6 w-full max-w-md">
        {['DUEÑO', 'GERENCIA', 'CAJA', 'MESERO'].map((role, idx) => (
          <button key={role} onClick={() => { const p = prompt(`PIN ${role}:`); if(p) login(p); }} className={`p-6 rounded-xl text-lg font-bold shadow-lg transform hover:scale-105 transition ${idx===0?'bg-yellow-600':idx===1?'bg-blue-600':idx===2?'bg-green-600':'bg-purple-600'}`}> {role}</button>
        ))}
        <button onClick={() => { const p = prompt("PIN Cocina:"); if(p) login(p); }} className="col-span-2 p-4 bg-gray-700 rounded-xl font-bold border border-gray-500 hover:bg-gray-600 transition">COCINA</button>
        <button onClick={() => setShowClockModal(true)} className="col-span-2 p-4 bg-gray-800 hover:bg-gray-700 rounded-xl font-bold border-2 border-yellow-500 text-yellow-400 flex items-center justify-center gap-2 transition">
          <Clock size={22} /> MARCAR ENTRADA / SALIDA
        </button>
      </div>
      {showClockModal && <ClockModal supabase={supabase} onClose={() => setShowClockModal(false)} />}
    </div>
  );

  return (
    <div className="min-h-screen pb-20 bg-gray-100 font-sans">
      {/* ALERTA DE VERSION */}
      {showVersionAlert && (
        <div className="fixed top-0 left-0 w-full bg-green-500 text-white text-center p-2 font-bold z-[9999] no-print">
          VERSIÓN ACTUALIZADA V6 - NÓMINA, RELOJ DE ASISTENCIA Y CONTROL DE MERMAS
        </div>
      )}

      <nav className="bg-gray-900 text-white p-4 flex justify-between items-center sticky top-0 z-50 shadow-lg no-print">
        <div className="flex flex-col">
            <div className="font-bold text-lg text-yellow-400">DK <span className="text-xs text-gray-400">({user.role})</span></div>
            <div className="text-xs flex items-center gap-1">
                {currentSession ? <span className="text-green-400 flex items-center gap-1"><Unlock size={10}/> ABIERTO #{currentSession.id}</span> : <span className="text-red-500 flex items-center gap-1"><Lock size={10}/> CERRADO</span>}
            </div>
        </div>
        <div className="flex gap-2 flex-wrap justify-end">
            {['owner', 'manager'].includes(user.role) && <button title="Dashboard" onClick={() => setView('dashboard')} className={`p-2 rounded ${view==='dashboard'?'bg-yellow-600':'bg-gray-700'}`}><LayoutDashboard size={20}/></button>}
            {user.role === 'owner' && <button title="Inventario" onClick={() => setView('inventario')} className={`p-2 rounded ${view==='inventario'?'bg-yellow-600':'bg-gray-700'}`}><Package size={20}/></button>}
            {['manager', 'cocina'].includes(user.role) && <button title="Mermas" onClick={() => setView('mermas')} className={`p-2 rounded ${view==='mermas'?'bg-yellow-600':'bg-gray-700'}`}><AlertTriangle size={20}/></button>}
            {['owner', 'manager'].includes(user.role) && <button title="Nómina y Personal" onClick={() => { setNominaInitialTab('asistencia'); setView('nomina'); }} className={`p-2 rounded ${view==='nomina'?'bg-yellow-600':'bg-gray-700'}`}><Users size={20}/></button>}
            {['owner', 'manager'].includes(user.role) && <button title="Reportes" onClick={() => setView('reportes')} className={`p-2 rounded ${view==='reportes'?'bg-yellow-600':'bg-gray-700'}`}><TrendingUp size={20}/></button>}
            {user.role === 'cocina' && <button title="Cocina" onClick={() => setView('cocina')} className={`p-2 rounded ${view==='cocina'?'bg-yellow-600':'bg-gray-700'}`}><ClipboardList size={20}/></button>}
            <button title="Caja" onClick={() => setView('caja')} className={`p-2 rounded flex items-center gap-2 ${view==='caja'?'bg-yellow-600':'bg-gray-700'}`}><DollarSign size={20}/></button>
            {user.role !== 'cocina' && <button title="Pedidos" onClick={() => setView('pedidos')} className={`p-2 rounded ${view==='pedidos'?'bg-yellow-600':'bg-gray-700'}`}><ShoppingCart size={20}/></button>}
            <button title="Salir" onClick={() => window.location.reload()} className="p-2 bg-red-600 rounded"><LogOut size={20}/></button>
        </div>
      </nav>

      {view === 'dashboard' && (
          <div className="max-w-7xl mx-auto p-4 space-y-6 no-print">
              <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-purple-500 flex justify-between items-center">
                  <div>
                      <h3 className="font-bold text-lg">Control de Turno</h3>
                      {currentSession ? (<div className="text-sm text-gray-600">Abierto por: <strong>{currentSession.opened_by}</strong><br/>Base: <strong>${currentSession.base_amount}</strong></div>) : <p className="text-red-500 font-bold">Caja cerrada.</p>}
                  </div>
                  <div>
                      {!currentSession ? (
                          <button onClick={handleOpenSession} className="bg-green-600 text-white px-6 py-3 rounded font-bold hover:bg-green-700 flex items-center gap-2"><Unlock/> ABRIR CAJA</button>
                      ) : (
                          <button onClick={handleCloseSession} className="bg-red-600 text-white px-6 py-3 rounded font-bold hover:bg-red-700 flex items-center gap-2"><Lock/> CERRAR TURNO</button>
                      )}
                  </div>
              </div>
              <div className="bg-white p-6 rounded-lg shadow-md flex justify-between items-center">
                  <h2 className="text-xl font-bold text-gray-700">Tasa: <span className="text-green-600">1 USD = {tasa} Bs</span></h2>
                  <div className="flex gap-2"><input type="number" value={tasa} onChange={e => setTasa(e.target.value)} className="border p-2 rounded w-24" /><button onClick={async () => { await supabase.from('settings').upsert({ key:'tasa', value: { usd: tasa }}); alert("Guardado"); }} className="bg-blue-600 text-white p-2 rounded"><Save/></button></div>
              </div>
              
              {user.role === 'owner' && (
                  <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-blue-500">
                      <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><CreditCard className="text-blue-600"/> Métodos de Pago & Promociones</h3>
                      <div className="flex gap-2 mb-4 bg-gray-50 p-3 rounded items-end">
                          <div className="flex-1">
                              <label className="block text-xs font-bold mb-1">Nombre (Ej: Tarjeta VIP)</label>
                              <input value={newPayMethod.name} onChange={e => setNewPayMethod({...newPayMethod, name: e.target.value})} className="border p-2 rounded w-full" />
                          </div>
                          <div>
                              <label className="block text-xs font-bold mb-1">Moneda Base</label>
                              <select value={newPayMethod.currency} onChange={e => setNewPayMethod({...newPayMethod, currency: e.target.value})} className="border p-2 rounded w-full bg-white">
                                  <option value="USD">USD ($)</option>
                                  <option value="BS">Bs</option>
                                  <option value="OTRO">Otro (Obsequio/Canje)</option>
                              </select>
                          </div>
                          <button onClick={async () => { 
                              if(!newPayMethod.name) return;
                              await supabase.from('payment_methods').insert([newPayMethod]); 
                              setNewPayMethod({name: '', currency: 'USD'}); loadData(); 
                          }} className="bg-blue-600 text-white px-4 py-2 rounded font-bold hover:bg-blue-700 h-10">+</button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-3">
                          {paymentMethods.map(pm => (
                              <div key={pm.id} className="border p-3 rounded flex justify-between items-center bg-white shadow-sm">
                                  <div>
                                      <div className={`font-bold ${!pm.is_active ? 'line-through text-gray-400' : 'text-gray-800'}`}>{pm.name}</div>
                                      <div className="text-xs text-gray-500">{pm.currency}</div>
                                  </div>
                                  <button onClick={async () => { await supabase.from('payment_methods').update({is_active: !pm.is_active}).eq('id', pm.id); loadData(); }} className={`text-xs px-2 py-1 rounded font-bold ${pm.is_active ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>
                                      {pm.is_active ? 'Desactivar' : 'Activar'}
                                  </button>
                              </div>
                          ))}
                      </div>
                  </div>
              )}

              {user.role === 'owner' && (
                  <div className="bg-white p-6 rounded-lg shadow-md">
                      <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><TrendingDown className="text-red-500"/> Registrar Gasto</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-4 rounded">
                          <input placeholder="Descripción..." className="border p-2 rounded w-full" value={newExpense.desc} onChange={e => setNewExpense({...newExpense, desc: e.target.value})} />
                          <div className="flex gap-2">
                              <input type="number" placeholder="Monto ($)" className="border p-2 rounded w-full" value={newExpense.amount} onChange={e => setNewExpense({...newExpense, amount: e.target.value})} />
                              <select className="border p-2 rounded bg-white" value={newExpense.category} onChange={e => setNewExpense({...newExpense, category: e.target.value})}>
                                  <option>Nomina</option><option>Servicios</option><option>Otros</option><option value="Compra Inventario">Compra Inventario</option>
                              </select>
                          </div>
                          <div className="md:col-span-2 flex flex-wrap items-center gap-4 bg-white p-3 rounded border border-gray-200 shadow-sm">
                              <label className="flex items-center gap-2 font-bold text-sm text-gray-700 cursor-pointer">
                                  <input type="checkbox" checked={newExpense.isStock} onChange={e => setNewExpense({...newExpense, isStock: e.target.checked})} className="w-5 h-5 accent-blue-600" />
                                  ¿Es compra de insumo?
                              </label>
                              {newExpense.isStock && (
                                  <div className="flex gap-2 flex-1 min-w-[250px]">
                                      <select className="border p-2 rounded flex-1 bg-white" value={newExpense.ingredientId} onChange={e => setNewExpense({...newExpense, ingredientId: e.target.value})}>
                                          <option value="">Seleccione insumo...</option>
                                          {ingredients.map(i => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
                                      </select>
                                      <input type="number" placeholder="Cant." className="border p-2 rounded w-28" value={newExpense.quantity} onChange={e => setNewExpense({...newExpense, quantity: e.target.value})} />
                                  </div>
                              )}
                          </div>
                          <button onClick={registerExpenseTransaction} disabled={!currentSession} className="md:col-span-2 bg-red-600 text-white py-3 rounded font-bold shadow-md hover:bg-red-700 disabled:opacity-50 mt-2">Registrar Gasto</button>
                      </div>
                  </div>
              )}

              {user.role === 'owner' && (
                  <div className="bg-white p-6 rounded-lg shadow-md mt-6">
                      <div className="flex justify-between items-center mb-4">
                          <h3 className="font-bold text-lg flex items-center gap-2"><Users/> Personal</h3>
                          <div className="flex gap-2">
                              <button onClick={() => { setNominaInitialTab('config'); setView('nomina'); }} className="bg-blue-100 text-blue-700 px-3 py-1 rounded text-sm font-bold hover:bg-blue-200">Ir a Nómina</button>
                              <button onClick={() => handleStaff('add', { name: prompt("Nombre:"), role: prompt("Rol:") })} className="bg-green-600 text-white px-3 py-1 rounded flex items-center gap-1 text-sm"><PlusCircle size={16}/> Nuevo</button>
                          </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                          {staffList.map(s => (
                              <div key={s.id} className="border p-3 rounded flex justify-between items-center bg-gray-50">
                                  <div>
                                      <div className={`font-bold ${s.is_active === false ? 'line-through text-gray-400' : ''}`}>{s.name}</div>
                                      <div className="text-xs text-gray-500 uppercase">{s.role}</div>
                                  </div>
                                  <div className="flex gap-2">
                                      <button onClick={() => handleStaff('updatePin', s)} className="text-blue-500 hover:bg-blue-100 p-1 rounded font-bold text-xs">PIN</button>
                                      <button onClick={() => handleStaff('delete', s)} className="text-red-500 hover:bg-red-100 p-1 rounded"><Trash2 size={16}/></button>
                                  </div>
                              </div>
                          ))}
                      </div>
                  </div>
              )}
          </div>
      )}

      {view === 'mermas' && ['owner', 'manager', 'cocina'].includes(user.role) && (
          <div className="max-w-7xl mx-auto p-4 bg-white rounded shadow-lg mt-4 no-print">
              <h2 className="text-2xl font-bold mb-4 flex items-center gap-2 text-red-700"><AlertTriangle/> Control de Mermas</h2>
              <MermasModule
                  supabase={supabase}
                  user={user}
                  ingredients={ingredients}
                  currentSession={currentSession}
                  onDataChange={loadData}
              />
          </div>
      )}

      {view === 'nomina' && ['owner', 'manager'].includes(user.role) && (
          <NominaModule
              supabase={supabase}
              user={user}
              tasa={tasa}
              currentSession={currentSession}
              initialSubView={nominaInitialTab}
              onStaffChange={loadData}
          />
      )}

      {view === 'inventario' && (
            <div className="max-w-7xl mx-auto p-4 bg-white rounded shadow-lg no-print">
                <div className="flex flex-wrap justify-between items-center mb-6 gap-3 no-print">
                    <h2 className="text-2xl font-bold">Inventario</h2>
                    <div className="flex flex-wrap gap-4">
                        <button onClick={() => setInvSubView('platos')} className={`font-bold ${invSubView==='platos'?'text-yellow-600 border-b-2 border-yellow-600':''}`}>PLATOS</button>
                        <button onClick={() => setInvSubView('combos')} className={`font-bold flex items-center gap-1 ${invSubView==='combos'?'text-yellow-600 border-b-2 border-yellow-600':''}`}><Layers size={16}/> COMBOS</button>
                        <button onClick={() => setInvSubView('insumos')} className={`font-bold ${invSubView==='insumos'?'text-yellow-600 border-b-2 border-yellow-600':''}`}>INSUMOS</button>
                        <button onClick={() => setInvSubView('recetas')} className={`font-bold ${invSubView==='recetas'?'text-yellow-600 border-b-2 border-yellow-600':''}`}>RECETAS</button>
                        <button onClick={() => setInvSubView('mermas')} className={`font-bold flex items-center gap-1 ${invSubView==='mermas'?'text-red-600 border-b-2 border-red-600':'text-red-500'}`}><AlertTriangle size={16}/> MERMAS</button>
                    </div>
                </div>

                {invSubView === 'platos' && (
                    <div className="overflow-x-auto">
                        <div className="mb-4 flex justify-end">
                            <button onClick={handleAddProduct} className="bg-green-600 text-white px-3 py-1 rounded text-sm font-bold flex items-center gap-1"><PlusCircle size={16}/> Nuevo Plato</button>
                        </div>
                        <table className="w-full text-left border">
                            <thead><tr className="bg-gray-100 border-b"><th className="p-3">Plato</th><th className="p-3">Precio ($)</th>{user.role === 'owner' && <th className="p-3 no-print">Acciones</th>}</tr></thead>
                            <tbody>{products.map(p => (
                                <tr key={p.id} className="border-b hover:bg-gray-50">
                                    <td className="p-3 font-bold">
                                        {p.name}
                                        {isComboProduct(p.name) && <span className="ml-2 text-xs bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded font-bold">COMBO</span>}
                                    </td>
                                    <td className="p-3 text-green-600 font-bold">${p.price_usd}</td>
                                    {user.role === 'owner' && (
                                        <td className="p-3 no-print flex gap-2">
                                            <button onClick={async () => { const v = prompt("Nuevo Precio ($):", p.price_usd); if(v && !isNaN(v)) { await supabase.from('products').update({price_usd: parseFloat(v)}).eq('id', p.id); loadData(); }}} className="text-blue-600 hover:bg-blue-50 p-2 rounded"><Edit3 size={16}/></button>
                                            <button onClick={() => handleDeleteProduct(p.id)} className="text-red-500 hover:bg-red-50 p-2 rounded"><Trash2 size={16}/></button>
                                        </td>
                                    )}
                                </tr>
                            ))}</tbody>
                        </table>
                    </div>
                )}

                {invSubView === 'combos' && (
                    <div>
                        {comboTableMissing && (
                            <div className="mb-4 p-4 bg-yellow-50 border border-yellow-400 text-yellow-900 rounded text-sm">
                                <strong>Falta la tabla <code>combo_items</code> en Supabase.</strong> Ejecuta el script SQL en tu SQL Editor de Supabase y recarga la página para guardar combos.
                            </div>
                        )}
                        <div className="mb-4 flex flex-wrap justify-between items-center gap-3">
                            <div className="text-sm text-gray-600">Arma combos con platos existentes. Al vender un combo se descuentan automáticamente las recetas de cada plato que incluye.</div>
                            <button onClick={handleCreateCombo} className="bg-green-600 text-white px-4 py-2 rounded text-sm font-bold flex items-center gap-1 hover:bg-green-700"><PlusCircle size={16}/> Nuevo Combo</button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <div className="border-r pr-4 space-y-2 max-h-[60vh] overflow-y-auto">
                                <div className="text-xs font-bold text-gray-500 uppercase mb-2">Combos Activos</div>
                                {(() => {
                                    const comboProducts = products.filter(p => isComboProduct(p.name) || p.name === selectedCombo);
                                    if (comboProducts.length === 0) {
                                        return <div className="text-sm text-gray-400 italic py-4">Aún no hay combos configurados. Crea uno con "+ Nuevo Combo" o elige un plato abajo.</div>;
                                    }
                                    return comboProducts.map(p => (
                                        <div key={p.id} onClick={() => setSelectedCombo(p.name)} className={`cursor-pointer p-3 rounded border flex justify-between items-center ${selectedCombo === p.name ? 'bg-yellow-500 text-white border-yellow-600' : 'hover:bg-gray-100 text-gray-800'}`}>
                                            <div>
                                                <div className="font-bold">{p.name}</div>
                                                <div className={`text-xs ${selectedCombo === p.name ? 'text-yellow-100' : 'text-green-600 font-bold'}`}>${p.price_usd} • {(combos[p.name] || []).length} ítems</div>
                                            </div>
                                            <button onClick={(e) => { e.stopPropagation(); handleDeleteComboComplete(p.name); }} className={`p-1 rounded ${selectedCombo === p.name ? 'text-white hover:bg-yellow-600' : 'text-red-500 hover:bg-red-50'}`}><Trash2 size={16}/></button>
                                        </div>
                                    ));
                                })()}

                                <div className="pt-4 border-t mt-4">
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">O configurar un plato existente como combo:</label>
                                    <select className="w-full border p-2 rounded text-sm bg-white" value="" onChange={e => { if (e.target.value) setSelectedCombo(e.target.value); }}>
                                        <option value="">Seleccionar del menú...</option>
                                        {products.filter(p => !isComboProduct(p.name)).map(p => (
                                            <option key={p.id} value={p.name}>{p.name} (${p.price_usd})</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="md:col-span-2">
                                {selectedCombo ? (() => {
                                    const comboProd = products.find(p => p.name === selectedCombo);
                                    const currentItems = combos[selectedCombo] || [];
                                    const sumIndividual = currentItems.reduce((sum, ci) => {
                                        const sub = products.find(p => p.name === ci.product_name);
                                        return sum + ((sub?.price_usd || 0) * ci.quantity);
                                    }, 0);

                                    return (
                                        <>
                                            <div className="flex flex-wrap justify-between items-center border-b pb-3 mb-4 gap-2">
                                                <div>
                                                    <h3 className="font-bold text-xl">Combo: <span className="text-yellow-600">{selectedCombo}</span></h3>
                                                    <div className="text-sm text-gray-600">
                                                        Precio Combo: <strong className="text-green-600">${comboProd?.price_usd ?? 0}</strong>
                                                        {sumIndividual > 0 && <span className="ml-3">Valor por separado: <strong>${sumIndividual.toFixed(2)}</strong></span>}
                                                    </div>
                                                </div>
                                                {comboProd && (
                                                    <button onClick={async () => { const v = prompt("Nuevo Precio del Combo ($):", comboProd.price_usd); if(v && !isNaN(v)) { await supabase.from('products').update({price_usd: parseFloat(v)}).eq('id', comboProd.id); loadData(); }}} className="text-blue-600 border border-blue-200 hover:bg-blue-50 px-3 py-1 rounded text-sm font-bold flex items-center gap-1"><Edit3 size={14}/> Editar Precio</button>
                                                )}
                                            </div>

                                            <div className="bg-gray-50 p-3 rounded mb-4 flex flex-wrap gap-2 shadow-sm">
                                                <select className="flex-1 min-w-[200px] border p-2 rounded bg-white" value={newComboEntry.productName} onChange={e => setNewComboEntry({...newComboEntry, productName: e.target.value})}>
                                                    <option value="">Seleccione plato / bebida a incluir...</option>
                                                    {products.filter(p => p.name !== selectedCombo).map(p => (
                                                        <option key={p.id} value={p.name}>{p.name} (${p.price_usd})</option>
                                                    ))}
                                                </select>
                                                <input type="number" min="1" placeholder="Cant." className="w-24 border p-2 rounded" value={newComboEntry.quantity} onChange={e => setNewComboEntry({...newComboEntry, quantity: e.target.value})} />
                                                <button onClick={handleAddItemToCombo} className="bg-yellow-600 hover:bg-yellow-700 text-white px-4 py-2 rounded font-bold flex items-center gap-1"><PlusCircle size={18}/> Agregar</button>
                                            </div>

                                            <table className="w-full text-md border">
                                                <thead><tr className="bg-gray-100 border-b text-sm"><th className="p-3 text-left">Incluye</th><th className="p-3 text-left">Cantidad</th><th className="p-3 text-right">Acción</th></tr></thead>
                                                <tbody>
                                                    {currentItems.length === 0 ? (
                                                        <tr><td colSpan="3" className="p-4 text-center text-gray-400 italic">Agrega los platos o bebidas que forman este combo.</td></tr>
                                                    ) : currentItems.map(cItem => (
                                                        <tr key={cItem.id} className="border-b hover:bg-gray-50">
                                                            <td className="p-3 font-bold">{cItem.product_name}</td>
                                                            <td className="p-3 font-bold text-blue-700">{cItem.quantity} und</td>
                                                            <td className="p-3 text-right"><button onClick={() => handleRemoveComboItem(cItem.id)} className="text-red-500 hover:bg-red-50 p-2 rounded"><Trash2 size={16}/></button></td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </>
                                    );
                                })() : <div className="text-gray-400 italic text-center mt-10">Selecciona un combo de la izquierda o crea uno nuevo para armarlo</div>}
                            </div>
                        </div>
                    </div>
                )}

                {invSubView === 'insumos' && (
                    <div className="overflow-x-auto">
                        <div className="mb-4 flex justify-end"><button onClick={handleAddIngredient} className="bg-green-600 text-white px-3 py-1 rounded text-sm font-bold flex items-center gap-1"><PlusCircle size={16}/> Nuevo Insumo</button></div>
                        <table className="w-full text-left border">
                            <thead><tr className="bg-gray-100 border-b"><th className="p-3">Item</th><th className="p-3">Stock</th><th className="p-3">Und</th>{user.role === 'owner' && <th className="p-3 no-print">Acciones</th>}</tr></thead>
                            <tbody>{ingredients.map(ing => (
                                <tr key={ing.id} className="border-b hover:bg-gray-50">
                                    <td className="p-3">{ing.name}</td>
                                    <td className={`p-3 font-bold ${ing.stock < 10 ? 'text-red-600' : 'text-gray-800'}`}>{Number(ing.stock).toFixed(2)}</td>
                                    <td className="p-3 text-sm">{ing.unit}</td>
                                    {user.role === 'owner' && (<td className="p-3 no-print flex gap-2"><button onClick={async () => { const v = prompt("Stock:", ing.stock); if(v) { await supabase.from('ingredients').update({stock:v}).eq('id', ing.id); loadData(); }}} className="text-blue-600 hover:bg-blue-50 p-2 rounded"><Edit3 size={16}/></button><button onClick={() => handleDeleteIngredient(ing.id)} className="text-red-500 hover:bg-red-50 p-2 rounded"><Trash2 size={16}/></button></td>)}
                                </tr>
                            ))}</tbody>
                        </table>
                    </div>
                )}

                {invSubView === 'recetas' && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="border-r pr-4 max-h-[60vh] overflow-y-auto">{products.map(p => (<button key={p.id} onClick={() => setSelectedProductRecipe(p.name)} className={`w-full text-left p-3 rounded font-bold border-b ${selectedProductRecipe === p.name ? 'bg-blue-600 text-white' : 'hover:bg-gray-100 text-gray-700'}`}>{p.name}</button>))}</div>
                        <div className="md:col-span-2">{selectedProductRecipe ? (<><h3 className="font-bold mb-4 text-xl border-b pb-2">Receta: <span className="text-blue-600">{selectedProductRecipe}</span></h3><div className="bg-gray-50 p-3 rounded mb-4 flex gap-2 shadow-sm"><select className="flex-1 border p-2 rounded bg-white" value={newRecipeEntry.ingredientId} onChange={e => setNewRecipeEntry({...newRecipeEntry, ingredientId: e.target.value})}><option value="">Seleccione insumo...</option>{ingredients.map(i => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}</select><input type="number" placeholder="Cant." className="w-24 border p-2 rounded" value={newRecipeEntry.quantity} onChange={e => setNewRecipeEntry({...newRecipeEntry, quantity: e.target.value})} /><button onClick={handleAddIngredientToRecipe} className="bg-blue-600 text-white p-2 rounded font-bold"><PlusCircle/></button></div><table className="w-full text-md border"><tbody>{(recipes[selectedProductRecipe] || []).map(rItem => { const ing = ingredients.find(i => i.id === rItem.ingredientId); return (<tr key={rItem.id} className="border-b hover:bg-gray-50"><td className="p-3 font-bold">{ing?.name}</td><td className="p-3">{rItem.quantity} <span className="text-gray-500 text-sm">{ing?.unit}</span></td><td className="p-3 text-right"><button onClick={() => handleRemoveRecipeItem(rItem.id)} className="text-red-500 hover:bg-red-50 p-2 rounded"><Trash2 size={16}/></button></td></tr>) })}</tbody></table></>) : <div className="text-gray-400 italic text-center mt-10">Selecciona un plato de la lista izquierda para editar su receta</div>}</div>
                    </div>
                )}

                {invSubView === 'mermas' && (
                    <MermasModule
                        supabase={supabase}
                        user={user}
                        ingredients={ingredients}
                        currentSession={currentSession}
                        onDataChange={loadData}
                    />
                )}
            </div>
        )}

      {view === 'pedidos' && (
          <div className="max-w-7xl mx-auto p-4 grid grid-cols-1 md:grid-cols-3 gap-6 md:h-[82vh] no-print">
              <div className="md:col-span-2 flex flex-col bg-white p-4 rounded shadow-lg overflow-hidden">
                  <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
                      <h2 className="font-bold text-xl">Menú</h2>
                      <div className="flex gap-1 text-xs">
                          <button onClick={() => setMenuFilter('todos')} className={`px-3 py-1 rounded-full font-bold ${menuFilter === 'todos' ? 'bg-gray-900 text-yellow-400' : 'bg-gray-100 text-gray-600'}`}>Todos</button>
                          <button onClick={() => setMenuFilter('platos')} className={`px-3 py-1 rounded-full font-bold ${menuFilter === 'platos' ? 'bg-gray-900 text-yellow-400' : 'bg-gray-100 text-gray-600'}`}>Platos</button>
                          <button onClick={() => setMenuFilter('combos')} className={`px-3 py-1 rounded-full font-bold ${menuFilter === 'combos' ? 'bg-yellow-500 text-white' : 'bg-gray-100 text-gray-600'}`}>Combos</button>
                      </div>
                  </div>
                  <div className="relative mb-4">
                      <Search className="absolute left-3 top-2.5 text-gray-400" size={18}/>
                      <input
                          type="text"
                          placeholder="Buscar plato o combo en el menú..."
                          className="border p-2 pl-10 pr-10 rounded-lg w-full bg-gray-50 focus:bg-white focus:outline-none focus:border-yellow-500"
                          value={menuSearch}
                          onChange={e => setMenuSearch(e.target.value)}
                      />
                      {menuSearch && (
                          <button onClick={() => setMenuSearch('')} className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600">
                              <XCircle size={18}/>
                          </button>
                      )}
                  </div>
                  <div className="overflow-y-auto flex-1 pr-1">
                      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                          {products
                              .filter(p => {
                                  const matchSearch = p.name.toLowerCase().includes(menuSearch.trim().toLowerCase());
                                  const isCombo = isComboProduct(p.name);
                                  const matchFilter = menuFilter === 'todos' || (menuFilter === 'combos' ? isCombo : !isCombo);
                                  return matchSearch && matchFilter;
                              })
                              .map(p => {
                                  const comboList = combos[p.name];
                                  return (
                                  <div key={p.id} onClick={() => addToCart(p)} className={`cursor-pointer border p-4 rounded-lg transition transform hover:scale-[1.02] ${comboList?.length ? 'bg-yellow-50 border-yellow-300 hover:border-yellow-500' : 'bg-gray-50 hover:border-yellow-500 hover:bg-yellow-50'}`}>
                                      <div className="flex justify-between items-start gap-1">
                                          <h3 className="font-bold text-gray-800 leading-tight">{p.name}</h3>
                                          {comboList?.length > 0 && <span className="text-[10px] bg-yellow-500 text-white px-1.5 py-0.5 rounded font-bold shrink-0">COMBO</span>}
                                      </div>
                                      <p className="text-green-600 font-bold mt-1">${p.price_usd}</p>
                                      {comboList?.length > 0 && (
                                          <p className="text-[11px] text-gray-600 mt-1 leading-snug">
                                              {comboList.map(c => `${c.quantity}x ${c.product_name}`).join(' + ')}
                                          </p>
                                      )}
                                  </div>
                              );})}
                      </div>
                  </div>
              </div>
              <div className="bg-white p-4 rounded shadow-lg flex flex-col h-full">
                  <div className="flex justify-between items-center mb-2">
                      <h2 className="font-bold text-xl">Comanda</h2>
                      {cartTotalItems > 0 && <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-1 rounded-full font-bold">{cartTotalItems} ítems</span>}
                  </div>
                  <div className="flex gap-2 mb-3">
                      <select className="border p-2 rounded bg-white" value={serviceInfo.type} onChange={e => setServiceInfo({...serviceInfo, type: e.target.value})}>
                          <option>Mesa</option><option>Para Llevar</option><option>Delivery</option>
                      </select>
                      <input placeholder="Cliente/Mesa" className="border p-2 rounded w-full" onChange={e => setServiceInfo({...serviceInfo, val: e.target.value})} value={serviceInfo.val} />
                  </div>
                  <div className="flex-1 overflow-y-auto border-t py-2 space-y-2">
                      {cart.length === 0 ? (
                          <div className="text-gray-400 text-center text-sm italic mt-10">Toca los platos del menú para agregarlos. Puedes ajustar cantidades y detalles aquí.</div>
                      ) : cart.map(item => (
                          <div key={item.tempId} className="border rounded-lg p-2.5 bg-gray-50 text-sm">
                              <div className="flex justify-between items-start gap-2">
                                  <div className="flex-1">
                                      <div className="font-bold text-gray-800 leading-tight">{item.name}</div>
                                      <div className="text-xs text-green-700 font-bold">${(item.price_usd * (item.quantity || 1)).toFixed(2)} <span className="text-gray-400 font-normal">(${item.price_usd} c/u)</span></div>
                                  </div>
                                  <div className="flex items-center gap-1">
                                      <button onClick={() => updateCartQuantity(item.tempId, (item.quantity || 1) - 1)} className="bg-gray-200 hover:bg-gray-300 p-1 rounded"><Minus size={14}/></button>
                                      <input type="number" min="1" value={item.quantity || 1} onChange={e => updateCartQuantity(item.tempId, e.target.value)} className="w-10 text-center border rounded font-bold py-0.5 bg-white" />
                                      <button onClick={() => updateCartQuantity(item.tempId, (item.quantity || 1) + 1)} className="bg-gray-200 hover:bg-gray-300 p-1 rounded"><Plus size={14}/></button>
                                      <button onClick={() => removeFromCart(item.tempId)} className="text-red-500 hover:bg-red-50 p-1 rounded ml-1"><Trash2 size={16}/></button>
                                  </div>
                              </div>
                              <div className="flex gap-1 mt-2 items-center">
                                  <input placeholder="Detalles / Notas (ej: 2 sin cebolla, 1 full salsa)..." className="text-xs border rounded px-2 py-1 w-full bg-white" value={item.notes || ''} onChange={e => updateCartNote(item.tempId, e.target.value)} />
                                  <button onClick={() => duplicateCartItem(item)} title="Separar otra línea del mismo plato con distinta nota" className="text-[11px] bg-blue-100 text-blue-700 hover:bg-blue-200 px-2 py-1 rounded font-bold shrink-0">+ Nota</button>
                              </div>
                          </div>
                      ))}
                  </div>
                  <div className="pt-3 border-t space-y-2">
                      {cart.length > 0 && (
                          <div className="flex justify-between items-center bg-gray-900 text-white px-3 py-2 rounded-lg">
                              <span className="text-xs uppercase text-gray-300">Total Estimado</span>
                              <div className="text-right">
                                  <div className="font-bold text-lg text-yellow-400">${cartTotalUsd.toFixed(2)}</div>
                                  {tasa > 0 && <div className="text-[11px] text-gray-300">Bs {(cartTotalUsd * tasa).toFixed(2)}</div>}
                              </div>
                          </div>
                      )}
                      <button onClick={sendOrder} disabled={!currentSession} className="w-full bg-green-600 text-white py-3 rounded-lg font-bold text-lg disabled:bg-gray-400">{!currentSession ? 'CAJA CERRADA' : 'ENVIAR A COCINA'}</button>
                  </div>
              </div>
          </div>
      )}

      {view === 'cocina' && (
          <div className="max-w-7xl mx-auto p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 no-print">
              {orders.filter(o => o.status === 'pendiente').map(o => (
                  <div key={o.id} className="bg-white rounded-lg shadow-md overflow-hidden border-l-8 border-yellow-500">
                      <div className="bg-yellow-50 p-3 border-b border-yellow-100 flex justify-between items-center"><span className="font-bold text-lg text-gray-800">{o.service_type}</span><span className="text-sm font-bold bg-white px-2 rounded border">{o.info}</span></div>
                      <div className="p-4">
                          <ul className="space-y-3">
                              {o.order_items.map(item => (
                                  <li key={item.id} className="text-gray-800 leading-tight">
                                      <div className="font-bold text-lg">• {item.quantity || 1} x {item.product_name}</div>
                                      {combos[item.product_name]?.length > 0 && (
                                          <div className="text-xs text-gray-500 pl-3">
                                              ({combos[item.product_name].map(c => `${c.quantity * (item.quantity || 1)}x ${c.product_name}`).join(', ')})
                                          </div>
                                      )}
                                      {item.notes && <div className="text-red-600 text-sm bg-red-50 p-1 rounded mt-1">📝 {item.notes}</div>}
                                  </li>
                              ))}
                          </ul>
                      </div>
                      <div className="flex">
                         <button onClick={async () => { await supabase.from('orders').update({status:'listo'}).eq('id', o.id); fetchOrders(); }} className="flex-1 bg-green-600 text-white font-bold py-3 hover:bg-green-700">MARCAR LISTO ✅</button>
                         <button onClick={() => { setClosingData(null); setTicketType('full'); setLastOrderTicket({ ...o, items: o.order_items || [] }); setTimeout(()=>window.print(), 300); }} className="bg-gray-700 text-white px-4"><Printer size={20}/></button>
                      </div>
                  </div>
              ))}
          </div>
      )}

      {view === 'caja' && (
           <div className="max-w-7xl mx-auto p-4 grid grid-cols-1 md:grid-cols-2 gap-6 no-print">
              {!currentSession && (['owner', 'manager'].includes(user.role)) && (
                  <div className="col-span-2 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative text-center"><strong className="font-bold">¡La caja está cerrada!</strong> <button onClick={() => setView('dashboard')} className="mt-2 bg-red-600 text-white px-4 py-2 rounded font-bold">IR AL DASHBOARD</button></div>
              )}
              
              <div className="bg-white p-4 rounded shadow">
                  <div className="flex gap-4 mb-4 border-b pb-2">
                      <button onClick={()=>{setCajaTab('activas'); setSelectedOrder(null);}} className={`font-bold pb-2 border-b-2 ${cajaTab==='activas'?'text-blue-600 border-blue-600':'text-gray-400 border-transparent'}`}>Mesas Activas</button>
                      <button onClick={()=>{setCajaTab('cobrar'); setSelectedOrder(null);}} className={`font-bold pb-2 border-b-2 ${cajaTab==='cobrar'?'text-orange-600 border-orange-600':'text-gray-400 border-transparent'}`}>Cuentas por Cobrar</button>
                  </div>
                  
                  {(() => {
                      const displayOrders = cajaTab === 'activas' 
                          ? orders.filter(o => o.status !== 'pagado' && o.status !== 'credito')
                          : orders.filter(o => o.status === 'credito');

                      if (displayOrders.length === 0) return <div className="text-gray-400 text-center mt-8 italic">No hay órdenes en esta sección.</div>;

                      return displayOrders.map(o => {
                          const prevPaid = o.payments?.reduce((s, p) => s + p.amount_usd, 0) || 0;
                          return (
                          <div key={o.id} onClick={() => { setSelectedOrder(o); setCurrentPayments([]); setIsEditingOrder(false); }} className={`p-4 border-b cursor-pointer hover:bg-blue-50 flex justify-between items-center ${selectedOrder?.id === o.id ? 'bg-blue-100 border-l-4 border-blue-600' : ''}`}>
                              <div>
                                  <div className="font-bold text-lg">{o.service_type} - {o.info}</div>
                                  <span className={`text-xs px-2 py-1 rounded ${o.status==='listo'?'bg-green-200 text-green-800': o.status==='credito'?'bg-orange-200 text-orange-800':'bg-yellow-100 text-yellow-800'}`}>{o.status.toUpperCase()}</span>
                                  {prevPaid > 0 && o.status === 'credito' && <div className="text-xs text-blue-600 font-bold mt-1">Abonado: ${prevPaid.toFixed(2)}</div>}
                              </div>
                              <div className="flex items-center gap-2">
                                  <div className="text-right"><div className="font-bold text-xl">${o.total_usd.toFixed(2)}</div></div>
                                  <button onClick={(e) => { e.stopPropagation(); setClosingData(null); setTicketType('full'); setLastOrderTicket({ ...o, items: o.order_items || [] }); setTimeout(()=>window.print(), 300); }} className="bg-gray-200 p-2 rounded hover:bg-gray-300"><Printer size={16}/></button>
                                  {user.role === 'owner' && <button onClick={(e) => { e.stopPropagation(); handleDeleteOrder(o.id); }} className="bg-red-100 text-red-600 p-2 rounded hover:bg-red-200"><Trash2 size={16}/></button>}
                              </div>
                          </div>
                      )});
                  })()}
              </div>

              {selectedOrder && (
                  <div className="bg-white p-6 rounded shadow-lg h-fit sticky top-20">
                      <div className="flex justify-between border-b pb-2 mb-4">
                           {(['owner', 'manager', 'caja'].includes(user.role)) && (<button onClick={() => setIsEditingOrder(false)} className={`flex-1 py-2 font-bold ${!isEditingOrder ? 'border-b-4 border-blue-600 text-blue-800' : 'text-gray-400'}`}>COBRAR</button>)}
                           <button onClick={() => setIsEditingOrder(true)} className={`flex-1 py-2 font-bold ${isEditingOrder ? 'border-b-4 border-yellow-500 text-yellow-800' : 'text-gray-400'}`}>EDITAR</button>
                      </div>
                      {!isEditingOrder ? (
                          <>
                              <div className="mb-4 bg-gray-50 p-4 rounded text-center border">
                                  <div className="text-gray-500 text-sm">TOTAL DE LA CUENTA</div>
                                  <div className="text-4xl font-bold text-gray-900">${selectedOrder.total_usd.toFixed(2)}</div>
                                  {(() => {
                                      const prevPaid = selectedOrder.payments?.reduce((s, p) => s + p.amount_usd, 0) || 0;
                                      if (prevPaid > 0) return <div className="text-green-600 font-bold mt-2 text-sm bg-green-50 p-1 rounded">Pagado anteriormente: ${prevPaid.toFixed(2)}</div>;
                                      return null;
                                  })()}
                              </div>
                              <div className="mb-6 p-4 rounded border-2 text-center bg-white shadow-inner">
                                  {(() => {
                                      const previouslyPaid = selectedOrder.payments?.reduce((s, p) => s + p.amount_usd, 0) || 0;
                                      const paidNow = currentPayments.reduce((s, p) => s + p.amount_usd, 0);
                                      const remaining = selectedOrder.total_usd - previouslyPaid - paidNow;
                                      
                                      return remaining > 0.05 ? (
                                          <div className="text-red-600">
                                              <div className="text-xs font-bold uppercase">Saldo Pendiente a Cobrar</div>
                                              <div className="text-3xl font-bold">${remaining.toFixed(2)}</div>
                                              <div className="text-lg font-bold">Bs {(remaining * tasa).toFixed(2)}</div>
                                          </div>
                                      ) : (
                                          <div className="text-green-600 font-bold text-xl flex items-center justify-center gap-2">
                                              <div className="bg-green-100 p-2 rounded-full">✅</div> LISTO PARA PAGAR
                                          </div>
                                      );
                                  })()}
                              </div>
                              
                              <div className="mb-4 flex gap-2 justify-center">
                                  <button onClick={() => handleAddExtraToOrder('delivery')} className="px-3 py-1 bg-purple-100 text-purple-700 rounded text-sm font-bold flex items-center gap-1 hover:bg-purple-200"><Bike size={16}/> + DELIVERY</button>
                                  <button onClick={() => handleAddExtraToOrder('propina')} className="px-3 py-1 bg-yellow-100 text-yellow-700 rounded text-sm font-bold flex items-center gap-1 hover:bg-yellow-200"><Coins size={16}/> + PROPINA</button>
                              </div>
                              
                              <div className="mb-6">
                                  <div className="flex gap-2 mb-2">
                                      <input type="number" placeholder="Monto" className="border p-2 rounded flex-1 text-lg" value={payAmount} onChange={e => setPayAmount(e.target.value)} />
                                      <select className="border p-2 rounded bg-white" value={payMethod} onChange={e => setPayMethod(e.target.value)}>
                                          {paymentMethods.filter(pm => pm.is_active).map(pm => (
                                              <option key={pm.id} value={pm.name}>{pm.name}</option>
                                          ))}
                                      </select>
                                  </div>
                                  <button disabled={processing || !currentSession} onClick={() => { 
                                      const val = parseFloat(payAmount); 
                                      if (!val) return; 
                                      
                                      const methodObj = paymentMethods.find(m => m.name === payMethod);
                                      const isBs = methodObj?.currency === 'BS'; 
                                      if (isBs && (!tasa || parseFloat(tasa) <= 0)) {
                                          return alert("Configure una tasa BCV válida mayor a 0 en el Dashboard.");
                                      }
                                      const usdEquiv = isBs ? val / parseFloat(tasa) : val; 
                                      
                                      setCurrentPayments([...currentPayments, { method: payMethod, amount_usd: usdEquiv, amount_bs: isBs ? val : 0 }]); 
                                      setPayAmount(''); 
                                  }} className="w-full bg-blue-600 text-white py-2 rounded font-bold hover:bg-blue-700 disabled:opacity-50">Agregar Pago</button>
                              </div>

                              <div className="space-y-2 mb-6">
                                  {currentPayments.map((p, i) => (
                                      <div key={i} className="flex justify-between border-b pb-1 text-sm items-center">
                                          <span className="uppercase">{p.method}</span>
                                          <div className="flex items-center gap-2">
                                              <span>${p.amount_usd.toFixed(2)} {p.amount_bs > 0 && `(Bs ${p.amount_bs})`}</span>
                                              <button onClick={() => {const newP = [...currentPayments]; newP.splice(i, 1); setCurrentPayments(newP);}} className="text-red-500 hover:bg-red-50 p-1 rounded"><Trash2 size={16}/></button>
                                          </div>
                                      </div>
                                  ))}
                              </div>
                              
                              <div className="border-t pt-4">
                                  <button onClick={handlePayment} disabled={processing || !currentSession || (currentPayments.length === 0 && selectedOrder.status !== 'credito')} className="w-full bg-green-600 text-white py-3 rounded-xl font-bold text-xl shadow-lg hover:bg-green-700 disabled:opacity-50 disabled:bg-gray-400 mb-2">
                                      {!currentSession ? 'CAJA CERRADA' : currentPayments.length > 0 ? 'REGISTRAR PAGO' : 'NADA QUE COBRAR'}
                                  </button>
                                  
                                  {selectedOrder.status !== 'credito' && (
                                      <button onClick={handleSendToCredit} disabled={processing || !currentSession} className="w-full bg-orange-100 text-orange-700 border-2 border-orange-500 py-2 rounded-xl font-bold hover:bg-orange-200">
                                          ENVIAR A CRÉDITO
                                      </button>
                                  )}
                              </div>
                          </>
                      ) : (
                          <>
                              <div className="max-h-60 overflow-y-auto mb-4 border rounded">
                                  {selectedOrder.order_items?.map(item => (
                                      <div key={item.id} className="flex justify-between items-center p-2 border-b bg-white">
                                          <div>
                                              <div className="font-bold text-sm">{item.quantity || 1} x {item.product_name}</div>
                                              <div className="text-xs text-gray-500">${(item.price_at_time * (item.quantity || 1)).toFixed(2)} {(item.quantity || 1) > 1 && `($${item.price_at_time} c/u)`}</div>
                                              {item.notes && <div className="text-[11px] text-red-600 italic">📝 {item.notes}</div>}
                                          </div>
                                          <button onClick={() => handleRemoveItemFromOrder(item)} disabled={processing} className="text-red-500 hover:bg-red-50 p-2 rounded disabled:opacity-30"><XCircle size={20}/></button>
                                      </div>
                                  ))}
                              </div>
                              <div className="border-t pt-4 space-y-2">
                                  <div className="flex gap-2">
                                      <div className="w-20">
                                          <label className="block text-[10px] font-bold text-gray-500 uppercase">Cant.</label>
                                          <input type="number" min="1" className="border p-1.5 rounded w-full text-center font-bold" value={editAddQty} onChange={e => setEditAddQty(e.target.value)} />
                                      </div>
                                      <div className="flex-1">
                                          <label className="block text-[10px] font-bold text-gray-500 uppercase">Nota opcional</label>
                                          <input className="border p-1.5 rounded w-full text-sm" placeholder="Ej: sin cebolla..." value={editAddNote} onChange={e => setEditAddNote(e.target.value)} />
                                      </div>
                                  </div>
                                  <div className="flex items-center gap-2"><Search className="text-gray-400"/><input className="border p-2 rounded w-full" placeholder="Buscar plato o combo..." value={itemSearch} onChange={e => setItemSearch(e.target.value)} /></div>
                                  <div className="grid grid-cols-2 gap-2 h-36 overflow-y-auto">
                                      {products.filter(p => p.name.toLowerCase().includes(itemSearch.toLowerCase())).map(p => (
                                          <button key={p.id} disabled={processing} onClick={() => handleAddItemToOrder(p)} className="text-xs p-2 border rounded hover:bg-green-50 text-left disabled:opacity-50">
                                              <div className="font-bold">{p.name}</div>
                                              <div className="text-green-600">${p.price_usd}</div>
                                          </button>
                                      ))}
                                  </div>
                              </div>
                          </>
                      )}
                  </div>
              )}
          </div>
      )}

      {view === 'reportes' && (
          <div className="max-w-7xl mx-auto p-4 space-y-6 no-print">
              {user.role === 'owner' && (
                  <div className="bg-white p-6 rounded-lg shadow-md no-print border-l-4 border-indigo-500">
                      <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><TrendingUp className="text-indigo-600"/> Reporte Global</h3>
                      <div className="flex flex-wrap gap-4 items-end">
                          <div><label className="block text-sm font-bold mb-1">Desde</label><input type="date" className="border p-2 rounded" value={globalReportDates.start} onChange={e => setGlobalReportDates({...globalReportDates, start: e.target.value})} /></div>
                          <div><label className="block text-sm font-bold mb-1">Hasta</label><input type="date" className="border p-2 rounded" value={globalReportDates.end} onChange={e => setGlobalReportDates({...globalReportDates, end: e.target.value})} /></div>
                          <button onClick={handleGenerateGlobalReport} className="bg-indigo-600 text-white px-6 py-2 rounded font-bold hover:bg-indigo-700 flex gap-2 items-center"><FileText size={16}/> Generar</button>
                      </div>
                  </div>
              )}
              {currentSession && (<div className="bg-blue-50 p-6 rounded-lg border border-blue-200 flex justify-between items-center no-print"><div><h3 className="font-bold text-blue-900 text-lg">Turno Actual</h3><p className="text-sm text-blue-800">Ver corte sin cerrar.</p></div><button onClick={() => generateReportData(currentSession, false)} className="bg-blue-600 text-white px-4 py-2 rounded font-bold flex gap-2"><Eye/> VER CORTE PARCIAL</button></div>)}
              <div className="bg-white p-6 rounded-lg shadow-md no-print">
                  <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><Calendar/> Historial (Últimos 20)</h3>
                  <table className="w-full text-left border-collapse">
                      <thead><tr className="bg-gray-100 border-b"><th className="p-3">ID</th><th className="p-3">Fecha</th><th className="p-3">Abierto Por</th><th className="p-3">Cerrado Por</th><th className="p-3">Acción</th></tr></thead>
                      <tbody>{sessionHistory.map(session => (<tr key={session.id} className="border-b hover:bg-gray-50"><td className="p-3 font-mono">#{session.id}</td><td className="p-3">{new Date(session.closed_at).toLocaleString()}</td><td className="p-3">{session.opened_by}</td><td className="p-3">{session.closed_by}</td><td className="p-3"><button onClick={() => generateReportData(session, true)} className="text-blue-600 hover:underline flex gap-1 items-center font-bold"><Printer size={16}/> Ver</button></td></tr>))}</tbody>
                  </table>
              </div>
          </div>
      )}

      {lastOrderTicket && !closingData && (
        <div className="fixed inset-0 bg-black bg-opacity-80 z-[100] flex items-center justify-center no-print">
            <div className="bg-white p-4 w-80 text-black font-mono text-sm shadow-2xl rounded-lg">
                <div className="text-center font-bold text-lg border-b border-dashed pb-2 mb-2">{ticketType === 'anexo' ? 'ANEXO / AGREGADO' : 'COMANDA'}</div>
                <div className="mb-2">{lastOrderTicket.service_type}: <span className="font-bold">{lastOrderTicket.info}</span></div>
                <div className="border-t border-b border-dashed py-2 mb-3 max-h-60 overflow-y-auto space-y-1">
                    {(lastOrderTicket.items || lastOrderTicket.order_items || []).map((item, idx) => (
                        <div key={idx}>
                            <div className="font-bold">{item.quantity || 1} x {item.product_name}</div>
                            {combos[item.product_name]?.length > 0 && (
                                <div className="text-[11px] text-gray-600 pl-2">({combos[item.product_name].map(c => `${c.quantity * (item.quantity || 1)}x ${c.product_name}`).join(', ')})</div>
                            )}
                            {item.notes && <div className="text-xs italic text-gray-700 pl-2">Nota: {item.notes}</div>}
                        </div>
                    ))}
                </div>
                <button onClick={() => window.print()} className="w-full bg-orange-600 text-white p-3 rounded mb-2 font-bold">IMPRIMIR</button>
                <button onClick={() => setLastOrderTicket(null)} className="w-full bg-gray-200 p-2 rounded">CERRAR</button>
            </div>
        </div>
      )}

      {lastOrderTicket && !closingData && (
        <div id="ticket-impresion">
          <div className="ticket-centrado ticket-grande">DK FOOD HOUSE</div>
          <div className="ticket-centrado">DK</div>
          <div className="ticket-linea"></div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>{new Date().toLocaleDateString()}</span><span>{new Date().toLocaleTimeString()}</span></div>
          <div className="ticket-negrita" style={{ marginTop: '5px' }}>{lastOrderTicket.service_type}: {lastOrderTicket.info}</div>
          <div className="ticket-linea"></div>
          <div className="ticket-centrado ticket-negrita">{ticketType === 'anexo' ? '*** ANEXO ***' : 'COMANDA'}</div>
          <div className="ticket-linea"></div>
          {(lastOrderTicket.items || lastOrderTicket.order_items || []).map((item, index) => (
            <div key={index} style={{ marginBottom: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="ticket-negrita" style={{ fontSize: '18px' }}>{item.quantity || 1} x {item.product_name}</span></div>
                {combos[item.product_name]?.length > 0 && (
                    <div style={{ fontSize: '11px' }}>
                        Incluye: {combos[item.product_name].map(c => `${c.quantity * (item.quantity || 1)}x ${c.product_name}`).join(', ')}
                    </div>
                )}
                {item.notes && <div style={{ fontSize: '12px', fontStyle: 'italic' }}>(Nota: {item.notes})</div>}
            </div>
          ))}
          <div className="ticket-linea"></div>
        </div>
      )}

    {/* --- DOCUMENTOS DE IMPRESION --- */}
    {closingData && !closingData.isGlobal && (
        <div id="cierre-impresion" className="p-8 font-sans bg-white relative">
            <div className="no-print absolute top-0 right-0 p-4">
                <button onClick={() => setClosingData(null)} className="bg-red-600 text-white px-4 py-2 rounded font-bold">Cerrar Visualización</button>
            </div>
            
            <div className="border-b-2 border-black pb-4 mb-6 flex justify-between mt-8">
                <div>
                    <h1 className="text-3xl font-bold">REPORTE DETALLADO</h1>
                    <p className="text-gray-600">DK FOOD HOUSE - Control de Caja</p>
                    <p className="text-sm font-bold mt-2 bg-yellow-100 inline-block px-2 border border-yellow-300">
                        Tasa de Cambio: {closingData.tasa_calculo} Bs/$
                    </p>
                </div>
                <div className="text-right text-sm"><p><strong>Apertura:</strong> {closingData.opened_at}</p><p><strong>Cierre:</strong> {closingData.closed_at}</p><p><strong>Cerrado por:</strong> {closingData.closed_by}</p><p><strong>ID Sesión:</strong> #{closingData.id}</p></div>
            </div>

            <div className="mb-6 border rounded p-4 bg-gray-50">
                <h3 className="font-bold text-lg mb-2 border-b border-gray-300">BALANCE GENERAL</h3>
                <div className="grid grid-cols-2 gap-4 text-lg">
                    <div>Base Inicial: <span className="font-bold">${Number(closingData.base).toFixed(2)}</span></div>
                    <div>+ Ventas Totales: <span className="font-bold text-green-700">${closingData.sales.toFixed(2)}</span></div>
                    <div>- Gastos Registrados: <span className="font-bold text-red-600">${closingData.expenses.toFixed(2)}</span></div>
                    <div className="border-t border-black pt-2 font-bold text-xl col-span-2">TOTAL EN CAJA: ${closingData.net.toFixed(2)}</div>
                </div>
            </div>

            {closingData.sessionExpenses && closingData.sessionExpenses.length > 0 && (
                <div className="mb-6">
                    <h3 className="font-bold text-lg mb-2 border-b">GASTOS / SALIDAS</h3>
                    <table className="w-full text-xs border">
                        <thead className="bg-gray-100"><tr><th className="p-2 text-left">Hora</th><th className="p-2 text-left">Descripción</th><th className="p-2 text-left">Categoría</th><th className="p-2 text-right">Monto</th></tr></thead>
                        <tbody>{closingData.sessionExpenses.map(e => (<tr key={e.id} className="border-b"><td className="p-2">{new Date(e.created_at || e.date).toLocaleTimeString()}</td><td className="p-2 font-bold">{e.description}</td><td className="p-2 uppercase">{e.category}</td><td className="p-2 text-right text-red-600 font-bold">${e.amount.toFixed(2)}</td></tr>))}</tbody>
                    </table>
                </div>
            )}

            <div className="mb-6">
                <h3 className="font-bold text-lg mb-2 border-b">DESGLOSE DE MEDIOS DE PAGO</h3>
                <table className="w-full text-sm border">
                    <thead className="bg-gray-100"><tr><th className="p-2 text-left">Método</th><th className="p-2 text-right">Monto USD</th><th className="p-2 text-right">Equivalente Bs</th></tr></thead>
                    <tbody>
                        {Object.entries(closingData.breakdown).map(([m, v]) => (
                            <tr key={m} className="border-b">
                                <td className="p-2 uppercase font-bold">{m.replace('_', ' ')}</td>
                                <td className="p-2 text-right font-bold">${v.toFixed(2)}</td>
                                <td className="p-2 text-right text-gray-600 font-mono">Bs {(v * closingData.tasa_calculo).toFixed(2)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="mb-6 border-2 border-black p-4 rounded bg-white">
                <h3 className="font-bold text-center text-xl mb-4">ARQUEO DE EFECTIVO</h3>
                <div className="flex justify-around text-center">
                    <div><div className="text-sm text-gray-500">EFECTIVO USD (Inc. Base)</div><div className="text-4xl font-bold">${closingData.cashInUsd.toFixed(2)}</div></div>
                    <div><div className="text-sm text-gray-500">EFECTIVO BOLIVARES</div><div className="text-4xl font-bold">Bs {closingData.cashInBs.toFixed(2)}</div></div>
                </div>
            </div>
            
            {user.role === 'owner' && (
                <div className="mt-8 border-t-4 border-black pt-4 page-break">
                    <h2 className="text-2xl font-bold mb-4 text-center bg-black text-white py-1">DETALLE</h2>
                    
                    <div className="grid grid-cols-2 gap-8 mb-6">
                         <div><h4 className="font-bold border-b mb-2">Ranking Productos</h4><table className="w-full text-xs"><thead><tr><th className="text-left">Producto</th><th className="text-right">Cant.</th></tr></thead><tbody>{Object.entries(closingData.productCount).map(([name, qty]) => (<tr key={name} className="border-b"><td>{name}</td><td className="text-right font-bold">{qty}</td></tr>))}</tbody></table></div>
                         <div><h4 className="font-bold border-b mb-2">Consumo Insumos</h4><table className="w-full text-xs"><thead><tr><th className="text-left">Insumo</th><th className="text-right">Aprox</th></tr></thead><tbody>{Object.entries(closingData.inventoryUsage).map(([name, qty]) => (<tr key={name} className="border-b"><td>{name}</td><td className="text-right font-bold">{qty.toFixed(2)}</td></tr>))}</tbody></table></div>
                    </div>

                    {closingData.sessionWaste && closingData.sessionWaste.length > 0 && (
                        <div className="mb-6">
                            <h3 className="font-bold text-lg mb-2 border-b text-red-700">MERMAS / INSUMOS DAÑADOS EN TURNO</h3>
                            <table className="w-full text-xs border">
                                <thead className="bg-red-100">
                                    <tr><th className="p-1 text-left">Hora</th><th className="p-1 text-left">Insumo</th><th className="p-1 text-right">Cant.</th><th className="p-1 text-left">Motivo</th><th className="p-1 text-left">Nota</th><th className="p-1 text-left">Reg. Por</th></tr>
                                </thead>
                                <tbody>
                                    {closingData.sessionWaste.map((w, i) => (
                                        <tr key={i} className="border-b">
                                            <td className="p-1">{new Date(w.created_at).toLocaleTimeString()}</td>
                                            <td className="p-1 font-bold">{w.ingredient_name}</td>
                                            <td className="p-1 text-right text-red-600 font-bold">-{Number(w.quantity).toFixed(2)} {w.unit}</td>
                                            <td className="p-1">{w.reason}</td>
                                            <td className="p-1 italic">{w.notes || '-'}</td>
                                            <td className="p-1">{w.registered_by || '-'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <h3 className="font-bold text-lg mb-2 border-b">AUDITORÍA DE MESAS Y COBROS</h3>
                    <table className="w-full text-xs border">
                        <thead className="bg-gray-200">
                            <tr>
                                <th className="p-1 text-left">Hora</th>
                                <th className="p-1 text-left">Mesa/Cliente</th>
                                <th className="p-1 text-left">Consumo (Orden)</th>
                                <th className="p-1 text-left">Método Pago</th>
                                <th className="p-1 text-right">Monto</th>
                            </tr>
                        </thead>
                        <tbody>
                            {closingData.allPayments?.map((p, i) => (
                                <tr key={i} className="border-b hover:bg-gray-100">
                                    <td className="p-1">{new Date(p.created_at).toLocaleTimeString()}</td>
                                    <td className="p-1 font-bold">{p.client_info}</td>
                                    <td className="p-1 text-gray-600 italic">
                                        {p.items_detalle && p.items_detalle.length > 0 
                                            ? p.items_detalle.map(item => `${item.quantity} ${item.product_name}`).join(', ')
                                            : 'Sin detalle'}
                                    </td>
                                    <td className="p-1 uppercase">{p.method?.replace('_', ' ')}</td>
                                    <td className="p-1 text-right font-bold">${p.amount_usd.toFixed(2)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            
            <div className="mt-12 flex justify-between text-center pt-8">
                <div className="w-1/3 border-t border-black"><p>Firma Cajero Entrante</p></div>
                <div className="w-1/3 border-t border-black"><p>Firma Cajero Saliente / Manager</p></div>
            </div>
        </div>
    )}

    {closingData && closingData.isGlobal && (
        <div id="cierre-impresion" className="p-8 font-sans bg-white relative">
            <div className="no-print absolute top-0 right-0 p-4">
                <button onClick={() => setClosingData(null)} className="bg-red-600 text-white px-4 py-2 rounded font-bold">Cerrar Visualización</button>
            </div>
            
            <div className="border-b-2 border-black pb-4 mb-6 flex justify-between mt-8">
                <div><h1 className="text-3xl font-bold">REPORTE DIARIO GLOBAL</h1><p className="text-gray-600">DK FOOD HOUSE</p></div>
                <div className="text-right text-sm"><p><strong>Desde:</strong> {closingData.startDate}</p><p><strong>Hasta:</strong> {closingData.endDate}</p><p><strong>Turnos Auditados:</strong> {closingData.sessionsCount}</p></div>
            </div>

            <div className="mb-6 border rounded p-4 bg-gray-50">
                <h3 className="font-bold text-lg mb-2 border-b border-gray-300">BALANCE CONSOLIDADO</h3>
                <div className="grid grid-cols-2 gap-4 text-lg">
                    <div>Ventas Totales: <span className="font-bold text-green-700">${closingData.sales.toFixed(2)}</span></div>
                    <div>Gastos Totales: <span className="font-bold text-red-600">${closingData.expenses.toFixed(2)}</span></div>
                    <div className="border-t border-black pt-2 font-bold text-xl col-span-2 text-center bg-indigo-50 py-2 rounded mt-2">UTILIDAD NETA: ${closingData.net.toFixed(2)}</div>
                </div>
            </div>

            <div className="mb-6">
                <h3 className="font-bold text-lg mb-2 border-b">INGRESOS POR MEDIOS DE PAGO</h3>
                <table className="w-full text-sm border">
                    <thead className="bg-gray-100"><tr><th className="p-2 text-left">Método</th><th className="p-2 text-right">Monto</th></tr></thead>
                    <tbody>{Object.entries(closingData.breakdown).map(([m, v]) => (<tr key={m} className="border-b"><td className="p-2 uppercase">{m.replace('_', ' ')}</td><td className="p-2 text-right font-bold">${v.toFixed(2)}</td></tr>))}</tbody>
                </table>
            </div>

            <div className="grid grid-cols-2 gap-8 mb-6">
                 <div>
                    <h4 className="font-bold border-b mb-2">Productos Vendidos</h4>
                    <table className="w-full text-xs">
                        <thead><tr><th className="text-left">Producto</th><th className="text-right">Cant. Total</th></tr></thead>
                        <tbody>{Object.entries(closingData.productCount).sort((a,b)=>b[1]-a[1]).map(([name, qty]) => (<tr key={name} className="border-b"><td>{name}</td><td className="text-right font-bold text-indigo-700">{qty}</td></tr>))}</tbody>
                    </table>
                </div>
                <div>
                    <h4 className="font-bold border-b mb-2">Consumo Teórico de Insumos</h4>
                    <table className="w-full text-xs">
                        <thead><tr><th className="text-left">Insumo</th><th className="text-right">Gastado Aprox</th></tr></thead>
                        <tbody>{Object.entries(closingData.inventoryUsage).sort((a,b)=>b[1]-a[1]).map(([name, qty]) => (<tr key={name} className="border-b"><td>{name}</td><td className="text-right font-bold text-red-600">{qty.toFixed(2)}</td></tr>))}</tbody>
                    </table>
                </div>
            </div>

            {closingData.wasteList && closingData.wasteList.length > 0 && (
                <div className="mb-6">
                    <h3 className="font-bold text-lg mb-2 border-b text-red-700">RESUMEN DE MERMAS DEL PERÍODO</h3>
                    <table className="w-full text-xs border">
                        <thead className="bg-red-100">
                            <tr><th className="p-2 text-left">Fecha</th><th className="p-2 text-left">Insumo</th><th className="p-2 text-right">Cantidad</th><th className="p-2 text-left">Motivo</th><th className="p-2 text-right">Costo Est.</th><th className="p-2 text-left">Reg. Por</th></tr>
                        </thead>
                        <tbody>
                            {closingData.wasteList.map(w => (
                                <tr key={w.id} className="border-b">
                                    <td className="p-2">{new Date(w.created_at).toLocaleDateString()}</td>
                                    <td className="p-2 font-bold">{w.ingredient_name}</td>
                                    <td className="p-2 text-right text-red-600 font-bold">-{Number(w.quantity).toFixed(2)} {w.unit}</td>
                                    <td className="p-2">{w.reason}</td>
                                    <td className="p-2 text-right">${Number(w.estimated_cost || 0).toFixed(2)}</td>
                                    <td className="p-2">{w.registered_by || '-'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {closingData.expensesList && closingData.expensesList.length > 0 && (
                <div className="mb-6 page-break">
                    <h3 className="font-bold text-lg mb-2 border-b">RESUMEN DE GASTOS / SALIDAS</h3>
                    <table className="w-full text-xs border">
                        <thead className="bg-gray-100">
                            <tr><th className="p-2 text-left">Fecha</th><th className="p-2 text-left">Descripción</th><th className="p-2 text-left">Categoría</th><th className="p-2 text-right">Monto</th></tr>
                        </thead>
                        <tbody>
                            {closingData.expensesList.map(e => (
                                <tr key={e.id} className="border-b hover:bg-gray-50">
                                    <td className="p-2">{new Date(e.created_at || e.date).toLocaleDateString()}</td>
                                    <td className="p-2 font-bold">{e.description}</td>
                                    <td className="p-2 uppercase">{e.category}</td>
                                    <td className="p-2 text-right text-red-600 font-bold">${e.amount.toFixed(2)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    )}

      <style>{`
        @media print { .no-print { display: none !important; } .page-break { page-break-before: always; } }
        #ticket-impresion { font-family: monospace; width: 80mm; padding: 5px; background: white; color: black; }
        .ticket-centrado { text-align: center; }
        .ticket-grande { font-size: 24px; font-weight: bold; }
        .ticket-negrita { font-weight: bold; }
        .ticket-linea { border-bottom: 1px dashed black; margin: 5px 0; }
      `}</style>
    </div>
  );
}
