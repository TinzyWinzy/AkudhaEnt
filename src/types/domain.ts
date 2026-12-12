export enum QualityGrade {
  A = 'A',
  B = 'B',
  C = 'C'
}

export interface HarvesterRecord {
  harvester_id: string;
  harvester_name: string;
  region: string;
  raw_weight_kg: number;
  bag_count?: number;
  quality_grade: QualityGrade;
  payout_amount_usd: number;
  idempotent_uuid: string;
  offline_created_at: string;
  is_synced: boolean;
}

export interface ProcessingBatch {
  batch_id: string;
  raw_weight_kg: number;
  total_175ml_sachets_produced: number;
  date_processed: string;
  idempotent_uuid: string;
  offline_created_at: string;
  is_synced: boolean;
  yield_ratio: number;
  is_anomalous: boolean;
  waste_percentage: number;
  variance_note?: string;
  mixer_operator?: string;
  packed_by?: string;
  checked_by?: string;
  checked_into_storage?: boolean;
}

export interface StockCountRecord {
  idempotent_uuid: string;
  offline_created_at: string;
  is_synced: boolean;
  count_date: string;
  raw_bags_counted: number;
  raw_kg_counted: number;
  finished_units_counted: number;
  counted_by: string;
  second_counter: string;
}

export interface OutboundConsignment {
  consignment_id: string;
  hub_id: string;
  dispatcher_id: string;
  vendor_id: string;
  vendor_name: string;
  sachets_dispatched: number;
  sachets_returned_spoiled: number;
  sachets_sold: number;
  idempotent_uuid: string;
  offline_created_at: string;
  is_synced: boolean;
}

export interface Vendor {
  vendor_id: string;
  name: string;
  location: string;
  contact: string;
}
