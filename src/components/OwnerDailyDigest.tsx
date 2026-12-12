import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy } from 'lucide-react';
import type { HarvesterRecord, OutboundConsignment, ProcessingBatch } from '../types';
import { buildDailyDigest, digestFlags, formatDailyDigest } from '../lib/dailyDigest';
import { canSeeField } from '../lib/permissions';
import { useAuth } from '../hooks/useAuth';

interface OwnerDailyDigestProps {
  harvests: HarvesterRecord[];
  batches: ProcessingBatch[];
  consignments: OutboundConsignment[];
  pendingCount: number;
}

const usd = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);

// One owner view for the end of the factory day. Elvis records bags, mixer
// batches and packaging counts during the day and this panel turns those
// records into the update Tendai reviews, with integrity flags for balances
// that go negative, batches whose yield deviates and vendor stock that does
// not reconcile. Payout and yield detail follow the same field permissions
// as the ledger panels, so a role never sees money or yield figures that
// its permissions hide elsewhere.
export function OwnerDailyDigest({ harvests, batches, consignments, pendingCount }: OwnerDailyDigestProps) {
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);
  const digest = useMemo(
    () => buildDailyDigest({ harvests, batches, consignments, pendingCount, date: new Date().toISOString().slice(0, 10) }),
    [harvests, batches, consignments, pendingCount],
  );
  const canSeePayout = !!user && canSeeField(user.role, 'sourcing', 'payout_amount_usd');
  const canSeeYield = !!user && canSeeField(user.role, 'processing', 'yield_ratio');
  const flags = digestFlags(digest);
  const text = formatDailyDigest(digest, { canSeePayout, canSeeYield });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const stats: Array<[string, string]> = [
    ['Raw received today', `${digest.rawReceivedKgToday.toFixed(1)} kg in ${digest.bagsReceivedToday} bags`],
    ['Produced today', `${digest.sachetsProducedToday} sachets`],
    ['Vendor stock held', `${digest.vendorStockUnits} units`],
    ...(canSeePayout ? [['Harvester payouts total', usd(digest.payoutUsdTotal)] as [string, string]] : []),
    ...(digest.packingByToday.length > 0 ? digest.packingByToday.map(item => [`Packed by ${item.packedBy}`, `${item.units} units`] as [string, string]) : []),
  ];

  return (
    <section aria-labelledby="owner-digest-title" className="rounded-surface border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-brand-strong">End of day</p>
          <h2 id="owner-digest-title" className="font-display text-xl font-semibold">Owner daily update</h2>
          <p className="mt-1 max-w-xl text-sm leading-6 text-ink-muted">The factory record for {digest.date} in one place for Tendai. Copy the update to send it onward from this device.</p>
        </div>
        <button type="button" onClick={() => void copy()} className="flex min-h-11 items-center gap-2 rounded-control bg-ink px-4 text-sm font-semibold text-white hover:bg-brand-strong focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand">
          {copied ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy update'}
        </button>
      </div>

      <dl className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-control border border-line bg-canvas p-4">
            <dt className="text-sm text-ink-muted">{label}</dt>
            <dd className="mt-1 font-display text-xl font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      {canSeeYield && digest.anomalousBatches.length > 0 && (
        <ul className="mt-4 space-y-2" aria-label="Anomalous batches needing review">
          {digest.anomalousBatches.map(batch => (
            <li key={batch.batchId} className="flex items-start gap-2 rounded-control border border-status-warning/30 bg-status-warning-soft p-3 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-status-warning-ink" aria-hidden="true" />
              <span><strong>{batch.batchId}</strong> produced {batch.produced} of {batch.expected} expected sachets, variance {batch.varianceUnits} units. {batch.varianceNote ? `Reason recorded. ${batch.varianceNote}` : 'No reason recorded.'}</span>
            </li>
          ))}
        </ul>
      )}

      {flags.length > 0 ? (
        <ul className="mt-4 space-y-2" aria-label="Integrity flags">
          {flags.map(flag => (
            <li key={flag} role="alert" className="flex items-start gap-2 text-sm font-semibold text-status-danger">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {flag}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-status-success"><CheckCircle2 className="h-4 w-4" aria-hidden="true" /> No integrity flags. Balances reconcile on this device.</p>
      )}

      <details className="mt-4">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-ink-muted">Preview the copied update</summary>
        <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-control bg-ink p-4 font-mono text-sm leading-6 text-brand-soft">{text}</pre>
      </details>
    </section>
  );
}
