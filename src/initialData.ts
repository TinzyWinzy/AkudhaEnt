import { HarvesterRecord, OutboundConsignment, ProcessingBatch, Vendor } from './types';

// Real records are created inside Akudha. No demonstration people, vendors,
// harvests, production batches, consignments, hubs or dispatchers are shipped.
export const INITIAL_HARVESTERS: Array<{ id: string; name: string; region: string }> = [];
export const INITIAL_VENDORS: Vendor[] = [];
export const INITIAL_HUBS: Array<{ id: string; name: string }> = [];
export const INITIAL_DISPATCHERS: Array<{ id: string; name: string }> = [];
export const HISTORICAL_HARVESTS: HarvesterRecord[] = [];
export const HISTORICAL_BATCHES: ProcessingBatch[] = [];
export const HISTORICAL_CONSIGNMENTS: OutboundConsignment[] = [];
