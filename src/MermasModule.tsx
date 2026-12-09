// @ts-nocheck
import React, { useState, useEffect } from 'react';
import { AlertTriangle, TrendingDown, Edit3, Trash2 } from 'lucide-react';

const WASTE_REASONS = [
  'Dañado / Mal estado',
  'Vencido',
  'Error de cocina',
  'Derrame / Caída',
  'Consumo interno',
  'Otro'
];

export default function MermasModule({ supabase, user, ingredients, currentSession, onDataChange }) {
  const [wasteList, setWasteList] = useState([]);
  const [wasteTableMissing, setWasteTableMissing] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [newWaste, setNewWaste] = useState({
    ingredientId: '',
    quantity: '',
    reason: 'Dañado / Mal estado',
    estimatedCost: '',
    notes: ''
  });
  const [editingWaste, setEditingWaste] = useState(null);

  const loadWaste = async () => {
    const { data, error } = await supabase
      .from('inventory_waste')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      setWasteTableMissing(true);
    } else {
      setWasteTableMissing(false);
      setWasteList(data || []);
    }
  };

  useEffect(() => {
    loadWaste();
  }, []);

  const handleRegisterWaste = async () => {
    if (wasteTableMissing) return alert('Primero ejecuta el script SQL de inventory_waste en Supabase.');
    const qty = parseFloat(newWaste.quantity);
    if (!newWaste.ingredientId || !qty || qty <= 0) {
      return alert('Selecciona un insumo y una cantidad válida mayor a 0.');
    }
    const ing = ingredients.find(i => String(i.id) === String(newWaste.ingredientId));
    if (!ing) return;

    setProcessing(true);
    try {
      const { error } = await supabase.from('inventory_waste').insert([{
        ingredient_id: String(ing.id),
        ingredient_name: ing.name,
        unit: ing.unit || '',
        quantity: qty,
        reason: newWaste.reason,
        estimated_cost: parseFloat(newWaste.estimatedCost) || 0,
        notes: newWaste.notes.trim(),
        registered_by: user.name,
        session_id: currentSession ? String(currentSession.id) : null
      }]);
      if (error) throw error;

      const { data: freshIng } = await supabase
        .from('ingredients')
        .select('stock')
        .eq('id', ing.id)
        .maybeSingle();

      if (freshIng) {
        await supabase
          .from('ingredients')
          .update({ stock: parseFloat(freshIng.stock) - qty })
          .eq('id', ing.id);
      }

      setNewWaste({
        ingredientId: '',
        quantity: '',
        reason: 'Dañado / Mal estado',
        estimatedCost: '',
        notes: ''
      });
      alert('Merma registrada e inventario descontado ✅');
      await loadWaste();
      if (onDataChange) await onDataChange();
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleSaveEditWaste = async () => {
    if (user.role !== 'owner' || !editingWaste) return;
    const newQty = parseFloat(editingWaste.quantity);
    if (!newQty || newQty <= 0) return alert('Cantidad inválida.');

    setProcessing(true);
    try {
      const oldQty = parseFloat(editingWaste.originalQuantity);
      const diff = oldQty - newQty;

      const { error } = await supabase
        .from('inventory_waste')
        .update({
          quantity: newQty,
          reason: editingWaste.reason,
          estimated_cost: parseFloat(editingWaste.estimated_cost) || 0,
          notes: editingWaste.notes || ''
        })
        .eq('id', editingWaste.id);

      if (error) throw error;

      if (diff !== 0) {
        const { data: freshIng } = await supabase
          .from('ingredients')
          .select('stock')
          .eq('id', editingWaste.ingredient_id)
          .maybeSingle();

        if (freshIng) {
          await supabase
            .from('ingredients')
            .update({ stock: parseFloat(freshIng.stock) + diff })
            .eq('id', editingWaste.ingredient_id);
        }
      }

      setEditingWaste(null);
      await loadWaste();
      if (onDataChange) await onDataChange();
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleDeleteWaste = async (waste) => {
    if (user.role !== 'owner') return alert('Solo el Dueño puede eliminar mermas.');
    if (!confirm(`¿Eliminar esta merma de ${waste.quantity} ${waste.unit} de ${waste.ingredient_name}? Se devolverá la cantidad al inventario.`)) return;

    setProcessing(true);
    try {
      const { data: freshIng } = await supabase
        .from('ingredients')
        .select('stock')
        .eq('id', waste.ingredient_id)
        .maybeSingle();

      if (freshIng) {
        await supabase
          .from('ingredients')
          .update({ stock: parseFloat(freshIng.stock) + parseFloat(waste.quantity) })
          .eq('id', waste.ingredient_id);
      }

      await supabase.from('inventory_waste').delete().eq('id', waste.id);
      await loadWaste();
      if (onDataChange) await onDataChange();
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      {wasteTableMissing && (
        <div className="p-4 bg-yellow-50 border border-yellow-400 text-yellow-900 rounded text-sm">
          <strong>Falta la tabla <code>inventory_waste</code> en Supabase.</strong> Ejecuta el script SQL en Supabase y recarga la página.
        </div>
      )}

      <div className="bg-red-50 border border-red-200 p-4 rounded-lg">
        <h3 className="font-bold text-lg text-red-800 mb-3 flex items-center gap-2">
          <AlertTriangle size={20} /> Registrar Merma / Insumo Dañado
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Insumo</label>
            <select
              className="border p-2 rounded w-full bg-white"
              value={newWaste.ingredientId}
              onChange={e => setNewWaste({ ...newWaste, ingredientId: e.target.value })}
            >
              <option value="">Seleccione insumo...</option>
              {ingredients.map(i => (
                <option key={i.id} value={i.id}>
                  {i.name} (Stock: {Number(i.stock).toFixed(2)} {i.unit})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Cantidad a Descontar</label>
            <input
              type="number"
              step="0.01"
              min="0"
              placeholder="Ej: 2"
              className="border p-2 rounded w-full bg-white"
              value={newWaste.quantity}
              onChange={e => setNewWaste({ ...newWaste, quantity: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Motivo</label>
            <select
              className="border p-2 rounded w-full bg-white"
              value={newWaste.reason}
              onChange={e => setNewWaste({ ...newWaste, reason: e.target.value })}
            >
              {WASTE_REASONS.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Costo Estimado $ (Opcional)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              className="border p-2 rounded w-full bg-white"
              value={newWaste.estimatedCost}
              onChange={e => setNewWaste({ ...newWaste, estimatedCost: e.target.value })}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 mb-1">Observación / Detalle</label>
            <input
              placeholder="Ej: Pan húmedo, se quemó en plancha, lote vencido..."
              className="border p-2 rounded w-full bg-white"
              value={newWaste.notes}
              onChange={e => setNewWaste({ ...newWaste, notes: e.target.value })}
            />
          </div>
        </div>
        <button
          onClick={handleRegisterWaste}
          disabled={processing || wasteTableMissing}
          className="mt-4 bg-red-600 hover:bg-red-700 text-white px-5 py-2.5 rounded-lg font-bold flex items-center gap-2 disabled:opacity-50"
        >
          <TrendingDown size={18} /> Registrar Merma y Descontar del Stock
        </button>
      </div>

      <div className="overflow-x-auto">
        <div className="flex justify-between items-center mb-2">
          <h4 className="font-bold text-gray-700">Historial de Mermas Registradas</h4>
          {user.role !== 'owner' && (
            <span className="text-xs text-gray-500 italic">
              Solo el Dueño puede modificar o eliminar registros.
            </span>
          )}
        </div>
        <table className="w-full text-left border text-sm">
          <thead>
            <tr className="bg-gray-100 border-b">
              <th className="p-2.5">Fecha / Hora</th>
              <th className="p-2.5">Insumo</th>
              <th className="p-2.5">Cantidad</th>
              <th className="p-2.5">Motivo</th>
              <th className="p-2.5">Costo Est.</th>
              <th className="p-2.5">Detalle</th>
              <th className="p-2.5">Registrado Por</th>
              {user.role === 'owner' && <th className="p-2.5 text-right">Acciones</th>}
            </tr>
          </thead>
          <tbody>
            {wasteList.length === 0 ? (
              <tr>
                <td colSpan={user.role === 'owner' ? 8 : 7} className="p-6 text-center text-gray-400 italic">
                  No hay mermas registradas.
                </td>
              </tr>
            ) : wasteList.map(w => (
              <tr key={w.id} className="border-b hover:bg-gray-50">
                <td className="p-2.5 text-xs">{new Date(w.created_at).toLocaleString()}</td>
                <td className="p-2.5 font-bold">{w.ingredient_name}</td>
                <td className="p-2.5 font-bold text-red-600">-{Number(w.quantity).toFixed(2)} {w.unit}</td>
                <td className="p-2.5">
                  <span className="text-xs bg-red-100 text-red-800 px-2 py-0.5 rounded font-bold">{w.reason}</span>
                </td>
                <td className="p-2.5">{Number(w.estimated_cost || 0) > 0 ? `$${Number(w.estimated_cost).toFixed(2)}` : '-'}</td>
                <td className="p-2.5 text-xs text-gray-600">{w.notes || '-'}</td>
                <td className="p-2.5 text-xs font-bold">{w.registered_by || '-'}</td>
                {user.role === 'owner' && (
                  <td className="p-2.5 text-right flex justify-end gap-1">
                    <button
                      onClick={() => setEditingWaste({ ...w, originalQuantity: w.quantity })}
                      className="text-blue-600 hover:bg-blue-50 p-1.5 rounded"
                    >
                      <Edit3 size={16} />
                    </button>
                    <button
                      onClick={() => handleDeleteWaste(w)}
                      className="text-red-600 hover:bg-red-50 p-1.5 rounded"
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editingWaste && user.role === 'owner' && (
        <div className="fixed inset-0 bg-black bg-opacity-70 z-[120] flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 space-y-3">
            <h3 className="font-bold text-lg border-b pb-2">Editar Merma — {editingWaste.ingredient_name}</h3>
            <p className="text-xs text-gray-500">
              Al cambiar la cantidad, el stock del insumo se ajustará automáticamente por la diferencia.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Cantidad ({editingWaste.unit})</label>
                <input
                  type="number"
                  step="0.01"
                  className="border p-2 rounded w-full"
                  value={editingWaste.quantity}
                  onChange={e => setEditingWaste({ ...editingWaste, quantity: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Costo Est. ($)</label>
                <input
                  type="number"
                  step="0.01"
                  className="border p-2 rounded w-full"
                  value={editingWaste.estimated_cost || 0}
                  onChange={e => setEditingWaste({ ...editingWaste, estimated_cost: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Motivo</label>
              <select
                className="border p-2 rounded w-full bg-white"
                value={editingWaste.reason}
                onChange={e => setEditingWaste({ ...editingWaste, reason: e.target.value })}
              >
                {WASTE_REASONS.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Detalle</label>
              <input
                className="border p-2 rounded w-full"
                value={editingWaste.notes || ''}
                onChange={e => setEditingWaste({ ...editingWaste, notes: e.target.value })}
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                onClick={handleSaveEditWaste}
                disabled={processing}
                className="flex-1 bg-blue-600 text-white py-2 rounded font-bold disabled:opacity-50"
              >
                Guardar
              </button>
              <button onClick={() => setEditingWaste(null)} className="flex-1 bg-gray-200 py-2 rounded font-bold">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
