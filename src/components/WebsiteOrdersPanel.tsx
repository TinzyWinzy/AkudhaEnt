import { useEffect, useState } from 'react';
import { CheckCircle2, Package } from 'lucide-react';
import { apiFetch, readApiError } from '../lib/api';

interface WebsiteOrder {
  _id: string;
  orderRef: string;
  items: Array<{ name: string; size: string; qty: number; priceUsd?: number }>;
  totalUnits: number;
  totalAmountUsd?: number;
  status: 'new' | 'fulfilled';
  fulfilledBy?: string;
  createdAt?: string;
}

export function WebsiteOrdersPanel() {
  const [orders, setOrders] = useState<WebsiteOrder[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const response = await apiFetch('/api/orders');
      if (!response.ok) throw Error(await readApiError(response));
      setOrders(((await response.json()) as { data: WebsiteOrder[] }).data);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load website orders');
    } finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, []);

  const fulfill = async (id: string) => {
    const response = await apiFetch(`/api/orders/${id}/fulfill`, { method: 'POST' });
    if (!response.ok) { setError(await readApiError(response)); return; }
    await load();
  };

  return (
    <section aria-labelledby="website-orders-title" className="rounded-surface border border-line bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <div><p className="text-sm font-semibold text-brand-strong">Website sales</p><h2 id="website-orders-title" className="font-display text-xl font-semibold">Website orders</h2></div>
        <button type="button" onClick={() => void load()} className="min-h-11 rounded-control border border-line px-3 text-sm font-semibold">Refresh</button>
      </div>
      {loading ? <p className="mt-4 text-sm text-ink-muted" role="status">Loading website orders…</p>
        : orders.length === 0 ? <p className="mt-4 flex items-center gap-2 text-sm text-ink-muted"><Package className="h-4 w-4" aria-hidden="true" /> No website orders yet.</p>
        : <ul className="mt-4 space-y-3">{orders.map(order => (
          <li key={order._id} className="rounded-control border border-line bg-canvas p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-sm">{order.orderRef}</strong>
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${order.status === 'fulfilled' ? 'bg-status-success-soft text-status-success' : 'bg-status-warning-soft text-status-warning-ink'}`}>{order.status === 'fulfilled' ? `Fulfilled${order.fulfilledBy ? ` by ${order.fulfilledBy}` : ''}` : 'New'}</span>
            </div>
            <p className="mt-2 text-sm text-ink-muted">{order.items.map(item => `${item.name} (${item.size}) x ${item.qty}${item.priceUsd ? ` at $${item.priceUsd.toFixed(2)}` : ''}`).join(', ')}</p>
            <p className="mt-1 text-sm text-ink-muted">Total {order.totalUnits} units{order.totalAmountUsd !== undefined ? ` for $${order.totalAmountUsd.toFixed(2)}` : ''}{order.createdAt ? ` recorded ${new Date(order.createdAt).toLocaleString()}` : ''}</p>
            {order.status === 'new' && <button type="button" onClick={() => void fulfill(order._id)} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-control bg-ink px-4 text-sm font-semibold text-white"><CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Mark fulfilled</button>}
          </li>
        ))}</ul>}
      {error && <p role="alert" className="mt-3 text-sm text-status-danger">{error}</p>}
    </section>
  );
}
