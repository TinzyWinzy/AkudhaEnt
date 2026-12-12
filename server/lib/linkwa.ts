export class LinkwaError extends Error {
  readonly status: number;
  readonly retryAfter?: number;
  constructor(message: string, status: number, retryAfter?: number) {
    super(message);
    this.name = 'LinkwaError';
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

const LINKWA_API_BASE_URL = process.env.LINKWA_API_BASE_URL ?? 'https://sandbox.linkwa.co.zw/api/v1/third-party';

export function linkwaConfigured(): boolean {
  return !!process.env.LINKWA_API_KEY;
}

function requireApiKey(): string {
  const key = process.env.LINKWA_API_KEY;
  if (!key) throw new LinkwaError('LINKWA_API_KEY is not configured', 503);
  return key;
}

function minorToDecimal(minor: number): string {
  return (minor / 100).toFixed(2);
}

async function linkwaRequest<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(`${LINKWA_API_BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers: { Authorization: `Bearer ${requireApiKey()}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: options.body ? JSON.stringify(options.body) : undefined,
  }).catch((error) => {
    throw new LinkwaError(`Network error contacting Linkwa API: ${error instanceof Error ? error.message : String(error)}`, 0);
  });
  if (response.status === 429) {
    const retryAfter = response.headers.get('retry-after');
    throw new LinkwaError('Linkwa rate limit exceeded', 429, retryAfter ? parseInt(retryAfter, 10) : undefined);
  }
  if (!response.ok) {
    let detail = '';
    try { detail = ((await response.json()) as { message?: string }).message ?? ''; } catch { /* ignore parse errors */ }
    throw new LinkwaError(detail || `Linkwa API error (${response.status})`, response.status);
  }
  return (await response.json()) as T;
}

export interface CreatedPaymentLink {
  checkoutUrl: string;
  qrCode: string | null;
  externalPaymentLinkId: string;
  amount: number;
  currencyCode: string;
}

export async function linkwaCreatePaymentLink(input: {
  amountMinor: number;
  currencyCode: string;
  paymentLinkName: string;
  description?: string;
  returnUrl: string;
}): Promise<CreatedPaymentLink> {
  const result = await linkwaRequest<{ product: { checkout_url: string; amount: number; currency_code: string; qr_code: string | null; external_payment_link_id: string } }>(
    '/payment-links',
    {
      method: 'POST',
      body: {
        amount: Number(minorToDecimal(input.amountMinor)),
        currency_code: input.currencyCode,
        payment_link_name: input.paymentLinkName,
        description: input.description,
        return_url: input.returnUrl,
        skip_contact_step: true,
      },
    },
  );
  return {
    checkoutUrl: result.product.checkout_url,
    qrCode: result.product.qr_code,
    externalPaymentLinkId: result.product.external_payment_link_id,
    amount: result.product.amount,
    currencyCode: result.product.currency_code,
  };
}

export type PaymentStatusValue = 'PAID' | 'FAILED' | 'CANCELLED' | 'EXPIRED' | 'PENDING';

export interface PaymentStatus {
  paymentReference: string;
  currencyCode: string;
  status: PaymentStatusValue;
  shortUrl: string;
  amount: number;
  paymentDateTime: string | null;
}

export async function linkwaCheckPaymentStatus(shortUrl: string, paymentReference: string): Promise<PaymentStatus> {
  const result = await linkwaRequest<{
    payment_reference: string;
    currency_code: string;
    status: string;
    short_url: string;
    amount: number;
    payment_date_time: string | null;
  }>(`/payment-links/${encodeURIComponent(shortUrl)}/payments/${encodeURIComponent(paymentReference)}/status`);
  return {
    paymentReference: result.payment_reference,
    currencyCode: result.currency_code,
    status: linkwaStatusToGatewayStatus(result.status),
    shortUrl: result.short_url,
    amount: result.amount,
    paymentDateTime: result.payment_date_time,
  };
}

export function linkwaStatusToGatewayStatus(status: string): PaymentStatusValue {
  switch (status.toUpperCase()) {
    case 'COMPLETED':
    case 'PAID':
      return 'PAID';
    case 'FAILED':
      return 'FAILED';
    case 'CANCELLED':
      return 'CANCELLED';
    case 'EXPIRED':
      return 'EXPIRED';
    default:
      return 'PENDING';
  }
}
