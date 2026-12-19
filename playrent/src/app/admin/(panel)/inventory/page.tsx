import { getDb } from '@/lib/db';
import { listInventory } from '@/lib/inventory-admin';
import { InventoryManager } from '@/components/admin/InventoryManager';

export const metadata = { title: 'Склад · Staff' };

export default function InventoryPage() {
  const rows = listInventory(getDb());
  return <InventoryManager rows={rows} />;
}
