import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShoppingCart,
  Plus,
  CheckCircle2,
  AlertCircle,
  Trash2,
  DollarSign,
  Receipt,
  Sparkles,
  Layers,
  Edit2,
  FolderPlus,
  RefreshCw,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { Tabs } from '../../components/ui/Tabs';
import { useData } from '../../contexts/DataContext';
import { livingService } from '../../services/livingService';
import { ShoppingItem } from '../../types';

interface BackendShoppingList {
  id: string;
  name: string;
  items: any[];
}

export const LivingShoppingPage: React.FC = () => {
  const { activeWorkspace, currentUser } = useData();
  const navigate = useNavigate();

  const [lists, setLists] = useState<BackendShoppingList[]>([]);
  const [activeListId, setActiveListId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Add Item Modal states
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState<ShoppingItem['category']>('Pantry');
  const [itemQuantity, setItemQuantity] = useState('1 pack');
  const [itemUrgent, setItemUrgent] = useState(false);
  const [estimatedCost, setEstimatedCost] = useState('');

  // List Modal states (Create / Rename)
  const [isListModalOpen, setIsListModalOpen] = useState(false);
  const [isRenamingList, setIsRenamingList] = useState(false);
  const [listName, setListName] = useState('');

  const loadLists = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setIsLoading(true);
    try {
      const fetchedLists = await livingService.getShoppingLists(activeWorkspace.id);
      if (fetchedLists && fetchedLists.length > 0) {
        setLists(fetchedLists);
        setActiveListId((prev) => (fetchedLists.some((l: any) => l.id === prev) ? prev : fetchedLists[0].id));
      } else {
        // Create initial default list if none exist
        const initial = await livingService.createShoppingList(activeWorkspace.id, 'Main Groceries');
        setLists([initial]);
        setActiveListId(initial.id);
      }
    } catch (err) {
      console.warn('Failed to load shopping lists:', err);
    } finally {
      setIsLoading(false);
    }
  }, [activeWorkspace?.id]);

  useEffect(() => {
    loadLists();
  }, [loadLists]);

  const activeList = useMemo(() => {
    return lists.find((l) => l.id === activeListId) || lists[0] || null;
  }, [lists, activeListId]);

  const activeItems: ShoppingItem[] = useMemo(() => {
    if (!activeList || !activeList.items) return [];
    return activeList.items.map((it: any) => ({
      id: it.id,
      name: it.name,
      category: (it.category || 'Pantry') as ShoppingItem['category'],
      quantity: String(it.quantity || '1'),
      addedById: it.addedById || '',
      addedByName: it.addedBy?.fullName || 'Roommate',
      urgent: it.urgent || false,
      purchased: !!it.isPurchased,
      estimatedCost: it.estimatedCost ? Number(it.estimatedCost) : undefined,
    }));
  }, [activeList]);

  const filteredItems = useMemo(() => {
    return activeItems.filter((item) => {
      return selectedCategory === 'ALL' || item.category === selectedCategory;
    });
  }, [activeItems, selectedCategory]);

  const pendingItems = filteredItems.filter((i) => !i.purchased);
  const purchasedItems = filteredItems.filter((i) => i.purchased);

  // List handlers
  const handleOpenCreateList = () => {
    setIsRenamingList(false);
    setListName('');
    setIsListModalOpen(true);
  };

  const handleOpenRenameList = () => {
    if (!activeList) return;
    setIsRenamingList(true);
    setListName(activeList.name);
    setIsListModalOpen(true);
  };

  const handleSaveList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listName.trim() || !activeWorkspace?.id) return;

    if (isRenamingList && activeList) {
      await livingService.updateShoppingList(activeWorkspace.id, activeList.id, listName.trim());
    } else {
      const created = await livingService.createShoppingList(activeWorkspace.id, listName.trim());
      setActiveListId(created.id);
    }
    setIsListModalOpen(false);
    await loadLists();
  };

  const handleDeleteList = async () => {
    if (!activeList || !activeWorkspace?.id) return;
    if (lists.length <= 1) {
      alert('You must keep at least one active shopping list.');
      return;
    }
    if (window.confirm(`Delete list "${activeList.name}" and all its items?`)) {
      await livingService.deleteShoppingList(activeWorkspace.id, activeList.id);
      await loadLists();
    }
  };

  // Item handlers
  const openAddItemModal = () => {
    setEditingItem(null);
    setItemName('');
    setItemCategory('Pantry');
    setItemQuantity('1 pack');
    setItemUrgent(false);
    setEstimatedCost('');
    setIsItemModalOpen(true);
  };

  const openEditItemModal = (item: ShoppingItem) => {
    setEditingItem(item);
    setItemName(item.name);
    setItemCategory(item.category);
    setItemQuantity(item.quantity);
    setItemUrgent(item.urgent);
    setEstimatedCost(item.estimatedCost ? String(item.estimatedCost) : '');
    setIsItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim() || !activeList || !activeWorkspace?.id) return;

    const numQty = parseInt(itemQuantity, 10) || 1;

    if (editingItem) {
      await livingService.updateShoppingItem(activeWorkspace.id, activeList.id, editingItem.id, {
        name: itemName.trim(),
        quantity: numQty,
      });
    } else {
      await livingService.addShoppingItem(activeWorkspace.id, activeList.id, itemName.trim(), numQty);
    }

    setIsItemModalOpen(false);
    await loadLists();
  };

  const handleToggleItem = async (item: ShoppingItem) => {
    if (!activeList || !activeWorkspace?.id) return;
    await livingService.toggleShoppingItem(activeWorkspace.id, activeList.id, item.id, !item.purchased);
    await loadLists();
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!activeList || !activeWorkspace?.id) return;
    await livingService.deleteShoppingItem(activeWorkspace.id, activeList.id, itemId);
    await loadLists();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Shared Shopping Lists & Pantry Restocking
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Coordinate communal groceries, supplies, and household restocking for {activeWorkspace.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            icon={<Receipt className="w-4 h-4" />}
            onClick={() => navigate('/living/expenses')}
          >
            Split Expense
          </Button>
          <Button
            variant="outline"
            icon={<FolderPlus className="w-4 h-4" />}
            onClick={handleOpenCreateList}
          >
            New List
          </Button>
          <Button
            variant="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={openAddItemModal}
          >
            Add Item
          </Button>
        </div>
      </div>

      {/* Multiple Shopping Lists Tabs */}
      <div className="flex items-center justify-between border-b border-[#E3EAE4] dark:border-[#354A3D] pb-3 flex-wrap gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {lists.map((l) => {
            const isActive = l.id === activeListId;
            return (
              <button
                key={l.id}
                onClick={() => setActiveListId(l.id)}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${isActive
                    ? 'bg-[#234B3A] text-white shadow-sm'
                    : 'bg-[#F3F5F2] dark:bg-[#1D2A23] text-[#78847C] dark:text-[#B1BDB4] hover:bg-[#E7EFE8] dark:hover:bg-[#26372E]'
                  }`}
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span>{l.name}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${isActive ? 'bg-white/20 text-white' : 'bg-black/10 text-[#78847C]'}`}>
                  {l.items?.length || 0}
                </span>
              </button>
            );
          })}
        </div>

        {activeList && (
          <div className="flex items-center gap-2">
            <button
              onClick={handleOpenRenameList}
              className="text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] hover:text-[#234B3A] dark:hover:text-[#8FAF9A] flex items-center gap-1"
              title="Rename active list"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Rename</span>
            </button>
            {lists.length > 1 && (
              <button
                onClick={handleDeleteList}
                className="text-xs font-semibold text-rose-500 hover:text-rose-700 flex items-center gap-1"
                title="Delete active list"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Category Filter Tabs */}
      <Tabs
        activeTab={selectedCategory}
        onChange={setSelectedCategory}
        tabs={[
          { id: 'ALL', label: 'All Items', count: activeItems.length },
          { id: 'Pantry', label: 'Pantry' },
          { id: 'Cleaning', label: 'Cleaning' },
          { id: 'Produce', label: 'Produce' },
          { id: 'Household', label: 'Household' },
          { id: 'Beverages', label: 'Beverages' },
        ]}
      />

      {/* Shopping List Items Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Needed for Pantry (Pending) */}
        <Card padding="none" className="overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between bg-[#F3F5F2]/50 dark:bg-[#1D2A23]/50">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
              <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                To Buy ({pendingItems.length})
              </h2>
            </div>
            <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
              List: {activeList?.name}
            </span>
          </div>

          <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
            {pendingItems.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#78847C] dark:text-[#B1BDB4]">
                Pantry is all stocked up! No items pending purchase.
              </div>
            ) : (
              pendingItems.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex items-center justify-between gap-3 hover:bg-black/[0.01] dark:hover:bg-white/[0.01] transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={item.purchased}
                      onChange={() => handleToggleItem(item)}
                      className="w-4 h-4 text-[#234B3A] rounded border-[#E3EAE4] focus:ring-[#234B3A] cursor-pointer"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#202B25] dark:text-[#F1F4F0]">
                          {item.name}
                        </span>
                        {item.urgent && (
                          <Badge variant="danger" size="sm" dot>
                            Urgent
                          </Badge>
                        )}
                        <Badge variant="neutral" size="sm">
                          {item.category}
                        </Badge>
                      </div>
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
                        Qty: {item.quantity} · Added by {item.addedByName}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openEditItemModal(item)}
                      className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 p-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                      title="Edit item"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteItem(item.id)}
                      className="text-red-500 hover:text-red-700 p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                      title="Delete item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Recently Purchased */}
        <Card padding="none" className="overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between bg-[#F3F5F2]/50 dark:bg-[#1D2A23]/50">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                Purchased & Stocked ({purchasedItems.length})
              </h2>
            </div>
            <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
              Checked off
            </span>
          </div>

          <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
            {purchasedItems.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#78847C] dark:text-[#B1BDB4]">
                No recently purchased items.
              </div>
            ) : (
              purchasedItems.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex items-center justify-between gap-3 bg-emerald-50/20 dark:bg-emerald-950/10"
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={item.purchased}
                      onChange={() => handleToggleItem(item)}
                      className="w-4 h-4 text-[#234B3A] rounded border-[#E3EAE4] focus:ring-[#234B3A] cursor-pointer"
                    />
                    <div>
                      <span className="line-through text-sm font-semibold text-[#78847C] dark:text-[#B1BDB4]">
                        {item.name}
                      </span>
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
                        Qty: {item.quantity} · Added by {item.addedByName}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => handleDeleteItem(item.id)}
                    className="text-[#78847C] hover:text-red-600 p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                    title="Delete item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Add / Edit Item Modal */}
      <Modal
        isOpen={isItemModalOpen}
        onClose={() => setIsItemModalOpen(false)}
        title={editingItem ? 'Edit Shopping Item' : `Add Item to "${activeList?.name || 'Shopping List'}"`}
        description="Specify product name, quantity, category, and urgency level"
      >
        <form onSubmit={handleSaveItem} className="space-y-4">
          <Input
            label="Product Name"
            placeholder="e.g. Extra Virgin Olive Oil"
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Category"
              value={itemCategory}
              onChange={(e) => setItemCategory(e.target.value as any)}
            >
              <option value="Pantry">Pantry & Dry Goods</option>
              <option value="Produce">Produce & Fresh</option>
              <option value="Cleaning">Cleaning & Detergent</option>
              <option value="Household">Household & Paper</option>
              <option value="Beverages">Beverages & Coffee</option>
              <option value="Other">Other Goods</option>
            </Select>

            <Input
              label="Quantity"
              placeholder="e.g. 2 bottles, 500g"
              value={itemQuantity}
              onChange={(e) => setItemQuantity(e.target.value)}
              required
            />
          </div>

          <div className="flex items-center gap-2 p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D]">
            <input
              type="checkbox"
              id="urgent"
              checked={itemUrgent}
              onChange={(e) => setItemUrgent(e.target.checked)}
              className="w-4 h-4 text-[#234B3A] rounded border-[#E3EAE4] focus:ring-[#234B3A]"
            />
            <label htmlFor="urgent" className="text-xs font-bold text-[#202B25] dark:text-[#F1F4F0] cursor-pointer">
              Mark as Urgent / Needed Immediately
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsItemModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              {editingItem ? 'Save Item' : 'Add to List'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create / Rename List Modal */}
      <Modal
        isOpen={isListModalOpen}
        onClose={() => setIsListModalOpen(false)}
        title={isRenamingList ? 'Rename Shopping List' : 'Create New Shopping List'}
        description="Organize household purchases into dedicated specialized lists"
      >
        <form onSubmit={handleSaveList} className="space-y-4">
          <Input
            label="List Name"
            placeholder="e.g. Party Supplies, Weekly Produce, Hardware"
            value={listName}
            onChange={(e) => setListName(e.target.value)}
            required
          />

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" type="button" onClick={() => setIsListModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              {isRenamingList ? 'Save Name' : 'Create List'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
