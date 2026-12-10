import React, { useState } from 'react';
import {
  ShieldAlert,
  Plus,
  CheckCircle2,
  Volume2,
  UserCheck,
  Sparkles,
  Edit2,
  Trash2,
  Check,
  X,
  Shield,
  Layers,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { LivingRule } from '../../types';
import { hasWorkspacePermission } from '../../services/workspaceNavigation';

export const LivingRulesPage: React.FC = () => {
  const { livingRules, addLivingRule, updateLivingRule, agreeToRule, deleteLivingRule, activeWorkspace, workspaceResourceStates, isWorkspaceDataLoading, refreshLivingRules } = useData();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<LivingRule | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<LivingRule['category']>('Shared Spaces');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [actingRuleId, setActingRuleId] = useState<string | null>(null);
  const canViewRules = hasWorkspacePermission(activeWorkspace, 'workspace:view') || hasWorkspacePermission(activeWorkspace, '*');
  const rulesResource = workspaceResourceStates.rules;

  const handleOpenAdd = () => {
    setActionError(null);
    setEditingRule(null);
    setTitle('');
    setDescription('');
    setCategory('Shared Spaces');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (rule: LivingRule) => {
    setActionError(null);
    setEditingRule(rule);
    setTitle(rule.title);
    setDescription(rule.description);
    setCategory(rule.category);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || isSaving) return;
    setIsSaving(true);
    setActionError(null);
    try {
      if (editingRule) {
        await updateLivingRule(editingRule.id, { title: title.trim(), description: description.trim(), category });
      } else {
        await addLivingRule({ title: title.trim(), description: description.trim(), category });
      }
      setIsModalOpen(false);
      setEditingRule(null);
      setTitle('');
      setDescription('');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'House rule could not be saved.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (ruleId: string) => {
    if (window.confirm('Are you sure you want to remove this house rule?')) {
      setActionError(null);
      try {
        await deleteLivingRule?.(ruleId);
      } catch (error) {
        setActionError(error instanceof Error ? error.message : 'House rule could not be deleted.');
      }
    }
  };

  const handleAcknowledge = async (ruleId: string) => {
    if (actingRuleId) return;
    setActingRuleId(ruleId);
    setActionError(null);
    try {
      await agreeToRule(ruleId);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Your acknowledgement could not be saved.');
    } finally {
      setActingRuleId(null);
    }
  };

  const getCategoryIcon = (cat: string) => {
    switch (cat) {
      case 'Noise & Quiet Hours':
        return <Volume2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      case 'Guest Policy':
        return <UserCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />;
      case 'Cleaning Standards':
        return <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
      default:
        return <ShieldAlert className="w-4 h-4 text-[#234B3A] dark:text-[#8FAF9A]" />;
    }
  };

  const filteredRules = livingRules.filter((r) => {
    if (filterCategory === 'ALL') return true;
    return r.category === filterCategory;
  });

  const categories = [
    'ALL',
    'Shared Spaces',
    'Noise & Quiet Hours',
    'Guest Policy',
    'Cleaning Standards',
    'Pets',
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Household Rules & Community Agreement
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Mutual co-living expectations, quiet hours, cleaning standards, and visitor policies in {activeWorkspace.name}
          </p>
        </div>
        {canViewRules && <Button
          variant="primary"
          icon={<Plus className="w-4 h-4" />}
          onClick={handleOpenAdd}
        >
          Propose House Rule
        </Button>}
      </div>

      {(isWorkspaceDataLoading || rulesResource?.status === 'loading') && <p role="status" className="rounded-xl border border-[#E3EAE4] bg-white p-3 text-sm text-[#78847C] dark:border-[#354A3D] dark:bg-[#202B25] dark:text-[#B1BDB4]">Loading household rules…</p>}
      {rulesResource?.status === 'error' && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{rulesResource.message || 'House rules could not be loaded.'} <Button variant="outline" size="sm" className="ml-2" onClick={() => void refreshLivingRules().catch(() => {})}>Retry</Button></div>}
      {actionError && !isModalOpen && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{actionError}</p>}

      {/* Category Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setFilterCategory(cat)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
              filterCategory === cat
                ? 'bg-[#234B3A] text-white dark:bg-[#8FAF9A] dark:text-[#141E18]'
                : 'bg-[#F3F5F2] dark:bg-[#1D2A23] text-[#78847C] dark:text-[#B1BDB4] hover:bg-[#E3EAE4]'
            }`}
          >
            {cat === 'ALL' ? 'All Rules' : cat}
          </button>
        ))}
      </div>

      {filteredRules.length === 0 && rulesResource?.status !== 'loading' && rulesResource?.status !== 'error' ? (
        <Card className="text-center py-12 space-y-3">
          <Shield className="w-10 h-10 mx-auto text-[#78847C] dark:text-[#B1BDB4] opacity-50" />
          <h3 className="text-base font-semibold text-[#202B25] dark:text-[#F1F4F0]">No house rules found</h3>
          <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] max-w-sm mx-auto">
            Propose clear guidelines on quiet hours, shared kitchen cleaning, or guest stays for household harmony.
          </p>
          {canViewRules && <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />} onClick={handleOpenAdd}>
            Propose First Rule
          </Button>}
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredRules.map((rule) => {
            const isConsensus = rule.agreedByCount >= rule.totalMembers;
            return (
              <Card key={rule.id} className="flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D]">
                        {getCategoryIcon(rule.category)}
                      </div>
                      <div>
                        <Badge variant="neutral" size="sm">
                          {rule.category}
                        </Badge>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {isConsensus ? (
                        <Badge variant="success" size="sm" dot>
                          Consensus Reached
                        </Badge>
                      ) : (
                        <Badge variant="warning" size="sm">
                          {rule.agreedByCount}/{rule.totalMembers} Agreed
                        </Badge>
                      )}
                      {canViewRules && <button
                        onClick={() => handleOpenEdit(rule)}
                        className="p-1 rounded text-[#78847C] hover:text-[#202B25] dark:hover:text-[#F1F4F0]"
                        title="Edit rule"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>}
                      {canViewRules && <button
                        onClick={() => handleDelete(rule.id)}
                        className="p-1 rounded text-rose-500 hover:text-rose-700"
                        title="Delete rule"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                      {rule.title}
                    </h3>
                    <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-1.5 leading-relaxed">
                      {rule.description}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                  <span className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
                    Updated {rule.updatedDate}
                  </span>
                  {canViewRules && <Button
                    variant={rule.hasUserAgreed ? 'secondary' : 'primary'}
                    size="sm"
                    icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                    onClick={() => void handleAcknowledge(rule.id)}
                    disabled={rule.hasUserAgreed || actingRuleId === rule.id}
                  >
                    {rule.hasUserAgreed ? 'You Acknowledged ✓' : 'I Agree & Sign'}
                  </Button>}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Propose / Edit Rule Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingRule ? 'Edit House Rule' : 'Propose New Household Rule'}
        description="Guidelines require agreement among roommates for co-living harmony"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {actionError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{actionError}</p>}
          <Input
            label="Rule Title"
            placeholder="e.g. Dishwasher Unloading Promptness"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />

          <Select
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value as any)}
          >
            <option value="Shared Spaces">Shared Spaces</option>
            <option value="Noise & Quiet Hours">Noise & Quiet Hours</option>
            <option value="Guest Policy">Guest Policy</option>
            <option value="Cleaning Standards">Cleaning Standards</option>
            <option value="Pets">Pets</option>
          </Select>

          <div>
            <label className="block text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase tracking-wider mb-1.5">
              Description / Policy Guidelines
            </label>
            <textarea
              className="w-full rounded-xl bg-white dark:bg-[#26372E] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] text-sm p-3 outline-none focus:ring-2 focus:ring-[#234B3A]"
              rows={3}
              placeholder="Explain the guideline, timing, and expectations..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSaving || !canViewRules}>
              {isSaving ? 'Saving…' : editingRule ? 'Save Changes' : 'Submit Proposal'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
