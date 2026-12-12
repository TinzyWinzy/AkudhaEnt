import { useState, type FormEvent } from 'react';
import { LOCALSTORAGE_KEYS } from '../constants';
import { useCatalogue } from '../hooks/useCatalogue';
import type { SyncPayload } from '../types';

interface StockCountPanelProps {
  rawBalanceKg: number;
  sachetBalance: number;
  onQueueOffline: (payload: SyncPayload) => void;
  onAddLog: (text: string, type: 'info' | 'success' | 'warn' | 'error') => void;
}

export function StockCountPanel(props: StockCountPanelProps) {
  const { rawBalanceKg, sachetBalance, onQueueOffline, onAddLog } = props;
  const [rawCounted, setRawCounted] = useState('');
  const [finishedCounted, setFinishedCounted] = useState('');
  const [counter, setCounter] = useState('Ivan');
  const [second, setSecond] = useState('Tendai');
  const today = new Date().toISOString().slice(0, 10);

  const rawCountedNum = Number(rawCounted) || 0;
  const finishedCountedNum = Number(finishedCounted) || 0;
  const rawVariance = rawCountedNum - rawBalanceKg;
  const finishedVariance = finishedCountedNum - sachetBalance;
  const rawVariancePct = rawBalanceKg ? Math.abs(rawVariance) / rawBalanceKg * 100 : 0;
  const finishedVariancePct = sachetBalance ? Math.abs(finishedVariance) / sachetBalance * 100 : 0;
  const flagged = rawVariancePct > 3 || finishedVariancePct > 3;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const id = crypto.randomUUID();
    const payload = {
      idempotent_uuid: id,
      offline_created_at: new Date().toISOString(),
      count_date: today,
      raw_counted_kg: rawCountedNum,
      finished_counted_units: finishedCountedNum,
      raw_system_kg: rawBalanceKg,
      finished_system_units: sachetBalance,
      raw_variance_kg: rawVariance,
      finished_variance_units: finishedVariance,
      counted_by: counter,
      second_counter: second,
      flagged,
    };
    const key = LOCALSTORAGE_KEYS.STOCK_COUNTS ?? 'akudha_stock_counts';
    try {
      const history = JSON.parse(localStorage.getItem(key) || '[]') as unknown[];
      localStorage.setItem(key, JSON.stringify([...history, payload].slice(-500)));
    } catch {
      // Local history is a convenience cache. The queued sync copy is what matters.
    }
    onQueueOffline({
      uuid: id,
      type: 'STOCK_COUNT',
      action: 'CREATE',
      payload,
      offline_created_at: payload.offline_created_at,
      status: 'PENDING',
    });
    onAddLog(`Stock count recorded by ${counter} with ${second}.${flagged ? ' Variance flagged.' : ''}`, flagged ? 'warn' : 'success');
    setRawCounted('');
    setFinishedCounted('');
  };

  return (
    <section className="mt-8 rounded-lg border border-charcoal-200 p-4" aria-labelledby="stock-count-title">
      <h4 id="stock-count-title" className="font-display font-semibold text-charcoal-900">Weekly two person physical count</h4>
      <p className="mt-1 text-sm text-charcoal-700">Today is {today}. Compare physical counts against the system. Variance beyond 3 percent is flagged, nothing is silently adjusted.</p>
      <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="text-sm"><label htmlFor="raw-counted-kg">Raw pulp counted (kg)</label><input id="raw-counted-kg" type="number" min="0" step="0.1" value={rawCounted} onChange={e => setRawCounted(e.target.value)} className="mt-1 w-full rounded border px-3 py-2" /></div>
        <div className="text-sm"><label htmlFor="finished-counted-units">Finished units counted</label><input id="finished-counted-units" type="number" min="0" step="1" value={finishedCounted} onChange={e => setFinishedCounted(e.target.value)} className="mt-1 w-full rounded border px-3 py-2" /></div>
        <div className="text-sm"><label htmlFor="counted-by">Counted by</label><select id="counted-by" value={counter} onChange={e => setCounter(e.target.value)} className="mt-1 w-full rounded border px-3 py-2"><option>Ivan</option><option>Tendai</option><option>Joe</option><option>Denzil</option><option>Watmore</option><option>Tatenda</option><option>Kuda</option></select></div>
        <div className="text-sm"><label htmlFor="second-counter">Second counter</label><input id="second-counter" type="text" value={second} onChange={e => setSecond(e.target.value)} className="mt-1 w-full rounded border px-3 py-2" /></div>
        <p className="text-sm text-charcoal-600">Raw system {rawBalanceKg.toFixed(1)} kg. Counted variance {rawVariance.toFixed(1)} kg.</p>
        <p className="text-sm text-charcoal-600">Finished system {sachetBalance}. Counted variance {finishedVariance} units.</p>
        <button type="submit" className="sm:col-span-2 min-h-11 rounded-lg bg-charcoal-900 px-4 text-sm font-bold text-white">Record count</button>
      </form>
    </section>
  );
}
