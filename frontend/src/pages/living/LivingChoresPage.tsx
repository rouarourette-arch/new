import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  Filter,
  Loader2,
  Pause,
  Pencil,
  Plus,
  RotateCcw,
  RotateCw,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { useData } from '../../contexts/DataContext';
import {
  livingService,
  type ChoreOccurrenceFilters,
} from '../../services/livingService';
import type {
  ChoreOccurrence,
  ChoreProposal,
  ChoreProposalStatus,
  ChoreTemplate,
  RecurringChoreFrequency,
  WorkspaceMember,
} from '../../types';
import {
  buildCreateChoreProposalPayload,
  buildCreateChoreTemplatePayload,
  buildUpdateChoreTemplatePayload,
  canCancelChoreOccurrence,
  canCompleteChoreOccurrence,
  canManageRecurringChores,
  canViewRecurringChores,
  classifyChoreOccurrences,
  getEligibleChoreMembers,
  haveRotationMembersChanged,
  isChoreOccurrenceOverdue,
  isChoreOwner,
  isChoreRoommate,
  validateChoreFormInput,
  type ChoreFormValues,
} from './livingChoresModel';

export { canManageRecurringChores, getEligibleChoreMembers, isChoreOwner };

type LoadStatus = 'loading' | 'success' | 'error';

type ChoreFilters = {
  fromDate: string;
  toDate: string;
  status: 'ALL' | ChoreOccurrence['status'];
  assignee: string;
  templateId: string;
};

const todayDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const shiftDate = (value: string, days: number) => {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const roleName = (role?: string | null) => role?.toUpperCase() ?? '';

const templateFormFrom = (template?: ChoreTemplate): ChoreFormValues => ({
  title: template?.title ?? '',
  description: template?.description ?? '',
  frequency: template?.frequency ?? 'WEEKLY',
  customIntervalDays: template?.customIntervalDays
    ? String(template.customIntervalDays)
    : '',
  startDate: template?.startDate ?? todayDate(),
  endDate: template?.endDate ?? '',
  dueOffsetDays: String(template?.dueOffsetDays ?? 0),
});

const personLabel = (member?: WorkspaceMember, fallback?: string | null) =>
  member?.name || member?.email || fallback || 'Household member';

const statusVariant = (
  status: string,
): 'success' | 'warning' | 'info' | 'neutral' => {
  if (status === 'COMPLETED' || status === 'ACTIVE' || status === 'APPROVED') {
    return 'success';
  }
  if (
    status === 'CANCELLED' ||
    status === 'ARCHIVED' ||
    status === 'REJECTED'
  ) {
    return 'neutral';
  }
  if (status === 'IN_PROGRESS' || status === 'PENDING') return 'info';
  return 'warning';
};

const statusLabel = (status: string) =>
  status
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const displayDate = (value?: string | null) =>
  value
    ? new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString()
    : 'Not set';

const displayDateTime = (value?: string | null) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString();
};

const defaultFilters = (): ChoreFilters => {
  const today = todayDate();
  return {
    fromDate: shiftDate(today, -30),
    toDate: shiftDate(today, 60),
    status: 'ALL',
    assignee: 'ALL',
    templateId: 'ALL',
  };
};

const blankState = (key: string) => ({
  scopeKey: key,
  occurrenceKey: '',
  occurrencesStatus: 'loading' as LoadStatus,
  occurrences: [] as ChoreOccurrence[],
  pagination: { page: 1, limit: 50, total: 0, totalPages: 0 },
  templatesStatus: 'loading' as LoadStatus,
  templateKey: '',
  templates: [] as ChoreTemplate[],
  proposalsStatus: 'loading' as LoadStatus,
  proposalKey: '',
  proposals: [] as ChoreProposal[],
  proposalsPagination: { page: 1, limit: 50, total: 0, totalPages: 0 },
});

export const ChoreMemberPicker: React.FC<{
  members: WorkspaceMember[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  label: string;
  fallbackNames?: Record<string, string>;
}> = ({ members, selectedIds, onChange, label, fallbackNames = {} }) => {
  const eligible = getEligibleChoreMembers(members);
  const eligibleIds = new Set(eligible.map((m) => m.userId!));

  const toggle = (id: string, checked: boolean) =>
    onChange(
      checked
        ? [...new Set([...selectedIds, id])]
        : selectedIds.filter((selected) => selected !== id),
    );

  const move = (from: number, to: number) => {
    if (to < 0 || to >= selectedIds.length) return;
    const next = [...selectedIds];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChange(next);
  };

  return (
    <fieldset className="space-y-2.5">
      <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">
        {label}
      </legend>
      {eligible.length ? (
        <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-[#E3EAE4] p-2 dark:border-[#354A3D]">
          {eligible.map((member) => (
            <label
              key={member.userId}
              className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-[#202B25] hover:bg-[#F3F5F2] dark:text-[#F1F4F0] dark:hover:bg-[#1D2A23]"
            >
              <input
                type="checkbox"
                checked={selectedIds.includes(member.userId!)}
                onChange={(event) =>
                  toggle(member.userId!, event.target.checked)
                }
                className="accent-[#234B3A]"
              />
              <span>{personLabel(member)}</span>
              <span className="ml-auto text-xs text-[#78847C] dark:text-[#B1BDB4]">
                {roleName(member.role).replace('WORKSPACE_', '')}
              </span>
            </label>
          ))}
        </div>
      ) : (
        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
          No active Owner or Roommate members are available.
        </p>
      )}

      {selectedIds.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-[#78847C] dark:text-[#B1BDB4]">
            Ordered rotation ({selectedIds.length} member
            {selectedIds.length === 1 ? '' : 's'}):
          </p>
          <ol className="space-y-1.5">
            {selectedIds.map((id, index) => {
              const member = eligible.find((item) => item.userId === id);
              const name = personLabel(member, fallbackNames[id]);
              const isEligible = eligibleIds.has(id);
              return (
                <li
                  key={id}
                  className="flex items-center gap-2 rounded-lg border border-[#E3EAE4] bg-[#F3F5F2]/50 px-2.5 py-1.5 text-xs text-[#202B25] dark:border-[#354A3D] dark:bg-[#1D2A23]/60 dark:text-[#F1F4F0]"
                >
                  <span className="font-semibold text-[#234B3A] dark:text-[#8FAF9A]">
                    {index + 1}.
                  </span>
                  <span className="flex-1 truncate">
                    {name}
                    {!isEligible && ' (ineligible — remove to save)'}
                  </span>
                  <button
                    type="button"
                    aria-label={`Move ${name} up`}
                    disabled={index === 0}
                    onClick={() => move(index, index - 1)}
                    className="rounded p-1 text-[#78847C] hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${name} down`}
                    disabled={index === selectedIds.length - 1}
                    onClick={() => move(index, index + 1)}
                    className="rounded p-1 text-[#78847C] hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${name}`}
                    onClick={() => toggle(id, false)}
                    className="rounded p-1 text-[#78847C] hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      ) : (
        <span className="block text-xs text-[#78847C] dark:text-[#B1BDB4]">
          No rotation members selected
        </span>
      )}
    </fieldset>
  );
};

const LoadMessage: React.FC<{
  state: LoadStatus;
  label: string;
  retry: () => void;
}> = ({ state, label, retry }) => {
  if (state === 'loading') {
    return (
      <div
        role="status"
        className="flex items-center gap-2 py-8 text-sm text-[#78847C] dark:text-[#B1BDB4]"
      >
        <Loader2 className="h-4 w-4" /> Loading {label}…
      </div>
    );
  }
  if (state === 'error') {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 py-6 text-sm text-red-700 dark:text-red-300"
      >
        <span>{label} could not be loaded.</span>
        <Button variant="outline" size="sm" onClick={retry}>
          Retry
        </Button>
      </div>
    );
  }
  return null;
};

export const LivingChoresSection: React.FC<{ embedded?: boolean }> = ({
  embedded = false,
}) => {
  const { activeWorkspace, currentUser, members, refreshWorkspaceMembers } = useData();
  const workspace = activeWorkspace;
  const workspaceId = workspace?.id ?? '';
  const currentUserId = currentUser?.id ?? '';
  const permissions = workspace?.permissions ?? [];
  const owner = isChoreOwner(workspace?.role);
  const roommate = isChoreRoommate(workspace?.role);
  const canView = canViewRecurringChores(workspace);
  const canManageTemplates = canManageRecurringChores(
    workspace?.role,
    permissions,
  );
  const canReviewProposals = canManageTemplates;
  const canSubmitProposal = canView && (owner || roommate);

  const eligibleMembers = useMemo(
    () => getEligibleChoreMembers(members),
    [members],
  );

  const [filters, setFilters] = useState<ChoreFilters>(defaultFilters);
  const [proposalStatusFilter, setProposalStatusFilter] = useState<
    'ALL' | ChoreProposalStatus
  >('ALL');
  const [page, setPage] = useState(1);
  const [proposalPage, setProposalPage] = useState(1);
  const [reloadVersion, setReloadVersion] = useState(0);

  const scopeKey = `${workspaceId}:${currentUserId}:${workspace?.role ?? ''}:${[...permissions].sort().join(',')}`;
  const queryKey = `${scopeKey}:${JSON.stringify(filters)}:${reloadVersion}`;
  const proposalKey = `${scopeKey}:${proposalStatusFilter}:${reloadVersion}`;
  const scopeRef = useRef(scopeKey);
  scopeRef.current = scopeKey;

  const [data, setData] = useState(() => blankState(''));
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const pendingRef = useRef<string | null>(null);

  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ChoreTemplate | null>(
    null,
  );
  const [templateForm, setTemplateForm] = useState<ChoreFormValues>(() =>
    templateFormFrom(),
  );
  const [templateRotationIds, setTemplateRotationIds] = useState<string[]>([]);
  const [templateFormError, setTemplateFormError] = useState<string | null>(
    null,
  );

  const [proposalModalOpen, setProposalModalOpen] = useState(false);
  const [proposalForm, setProposalForm] = useState<ChoreFormValues>(() =>
    templateFormFrom(),
  );
  const [proposalRotationIds, setProposalRotationIds] = useState<string[]>([]);
  const [proposalFormError, setProposalFormError] = useState<string | null>(
    null,
  );

  const [rotationTemplate, setRotationTemplate] =
    useState<ChoreTemplate | null>(null);
  const [rotationIds, setRotationIds] = useState<string[]>([]);

  const [cancelOccurrence, setCancelOccurrence] =
    useState<ChoreOccurrence | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const [archiveTemplate, setArchiveTemplate] = useState<ChoreTemplate | null>(
    null,
  );
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>(
    {},
  );

  useEffect(() => {
    pendingRef.current = null;
    setPendingAction(null);
    setActionError(null);
    setNotice(null);
    setFilters(defaultFilters());
    setProposalStatusFilter('ALL');
    setPage(1);
    setProposalPage(1);
    setTemplateModalOpen(false);
    setEditingTemplate(null);
    setProposalModalOpen(false);
    setRotationTemplate(null);
    setCancelOccurrence(null);
    setCancelReason('');
    setArchiveTemplate(null);
    setRejectReasons({});
  }, [scopeKey]);

  useEffect(() => {
    if (!workspaceId || workspace?.type !== 'LIVING' || !canView) {
      setData(blankState(queryKey));
      return;
    }
    if (filters.fromDate && filters.toDate && filters.fromDate > filters.toDate) {
      setData((previous) => ({
        ...previous,
        scopeKey,
        occurrenceKey: queryKey,
        occurrencesStatus: 'error',
        occurrences: [],
      }));
      return;
    }

    let cancelled = false;
    const requestFilters: ChoreOccurrenceFilters = {
      ...(filters.fromDate ? { fromDate: filters.fromDate } : {}),
      ...(filters.toDate ? { toDate: filters.toDate } : {}),
      ...(filters.status !== 'ALL' ? { status: filters.status } : {}),
      ...(filters.assignee === 'ME' && currentUserId
        ? { assignedUserId: currentUserId }
        : filters.assignee !== 'ALL' && filters.assignee !== 'ME'
          ? { assignedUserId: filters.assignee }
          : {}),
      ...(filters.templateId !== 'ALL'
        ? { templateId: filters.templateId }
        : {}),
      page,
      limit: 50,
    };

    setData((previous) => ({
      ...previous,
      scopeKey,
      occurrenceKey:
        page > 1 && previous.occurrenceKey === queryKey ? queryKey : '',
      occurrencesStatus: 'loading',
      occurrences:
        page > 1 && previous.occurrenceKey === queryKey
          ? previous.occurrences
          : [],
    }));

    void livingService
      .getChoreOccurrences(workspaceId, requestFilters)
      .then((result) => {
        if (cancelled || scopeRef.current !== scopeKey) return;
        setData((previous) => {
          const append = page > 1 && previous.occurrenceKey === queryKey;
          const items = append
            ? [
                ...previous.occurrences,
                ...result.occurrences.filter(
                  (item) =>
                    !previous.occurrences.some(
                      (existing) => existing.id === item.id,
                    ),
                ),
              ]
            : result.occurrences;
          return {
            ...previous,
            scopeKey,
            occurrenceKey: queryKey,
            occurrencesStatus: 'success',
            occurrences: items,
            pagination: result.pagination,
          };
        });
      })
      .catch(() => {
        if (!cancelled && scopeRef.current === scopeKey) {
          setData((previous) => ({
            ...previous,
            scopeKey,
            occurrenceKey: queryKey,
            occurrencesStatus: 'error',
            occurrences: page > 1 && previous.occurrenceKey === queryKey ? previous.occurrences : [],
          }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    workspaceId,
    workspace?.type,
    canView,
    scopeKey,
    queryKey,
    filters,
    page,
    currentUserId,
  ]);

  useEffect(() => {
    if (!workspaceId || !canManageTemplates) {
      setData((previous) => ({
        ...previous,
        scopeKey,
        templateKey: scopeKey,
        templatesStatus: 'success',
        templates: [],
      }));
      return;
    }

    let cancelled = false;
    setData((previous) => ({
      ...previous,
      scopeKey,
      templateKey: '',
      templatesStatus: 'loading',
      templates: previous.scopeKey === scopeKey ? previous.templates : [],
    }));

    void livingService
      .getChoreTemplates(workspaceId)
      .then((templates) => {
        if (!cancelled && scopeRef.current === scopeKey) {
          setData((previous) => ({
            ...previous,
            scopeKey,
            templateKey: scopeKey,
            templatesStatus: 'success',
            templates,
          }));
        }
      })
      .catch(() => {
        if (!cancelled && scopeRef.current === scopeKey) {
          setData((previous) => ({
            ...previous,
            scopeKey,
            templateKey: scopeKey,
            templatesStatus: 'error',
            templates: [],
          }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId, scopeKey, canManageTemplates, reloadVersion]);

  useEffect(() => {
    if (!workspaceId || !canSubmitProposal) {
      setData((previous) => ({
        ...previous,
        scopeKey,
        proposalKey,
        proposalsStatus: 'success',
        proposals: [],
        proposalsPagination: { page: 1, limit: 50, total: 0, totalPages: 0 },
      }));
      return;
    }

    let cancelled = false;
    setData((previous) => ({
      ...previous,
      scopeKey,
      proposalKey:
        proposalPage > 1 && previous.proposalKey === proposalKey
          ? proposalKey
          : '',
      proposalsStatus: 'loading',
      proposals:
        proposalPage > 1 && previous.proposalKey === proposalKey
          ? previous.proposals
          : [],
    }));

    void livingService
      .getChoreProposals(workspaceId, {
        ...(proposalStatusFilter !== 'ALL'
          ? { status: proposalStatusFilter }
          : {}),
        page: proposalPage,
        limit: 50,
      })
      .then((result) => {
        if (!cancelled && scopeRef.current === scopeKey) {
          setData((previous) => {
            const append =
              proposalPage > 1 && previous.proposalKey === proposalKey;
            const items = append
              ? [
                  ...previous.proposals,
                  ...result.proposals.filter(
                    (item) =>
                      !previous.proposals.some(
                        (existing) => existing.id === item.id,
                      ),
                  ),
                ]
              : result.proposals;
            return {
              ...previous,
              scopeKey,
              proposalKey,
              proposalsStatus: 'success',
              proposals: items,
              proposalsPagination: result.pagination,
            };
          });
        }
      })
      .catch(() => {
        if (!cancelled && scopeRef.current === scopeKey) {
          setData((previous) => ({
            ...previous,
            scopeKey,
            proposalKey,
            proposalsStatus: 'error',
            proposals:
              proposalPage > 1 && previous.proposalKey === proposalKey
                ? previous.proposals
                : [],
          }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    workspaceId,
    scopeKey,
    proposalKey,
    canSubmitProposal,
    proposalStatusFilter,
    proposalPage,
    reloadVersion,
  ]);

  const occurrenceState =
    data.occurrenceKey === queryKey ? data.occurrencesStatus : 'loading';
  const templatesState =
    data.templateKey === scopeKey
      ? data.templatesStatus
      : canManageTemplates
        ? 'loading'
        : 'success';
  const proposalsState =
    data.proposalKey === proposalKey
      ? data.proposalsStatus
      : canSubmitProposal
        ? 'loading'
        : 'success';

  const occurrences =
    data.occurrenceKey === queryKey ? data.occurrences : [];
  const templates = data.templateKey === scopeKey ? data.templates : [];
  const proposals = data.proposalKey === proposalKey ? data.proposals : [];

  const templateOptions = useMemo(() => {
    if (templates.length > 0) {
      return templates.map((t) => ({ id: t.id, title: t.title }));
    }
    const map = new Map<string, string>();
    for (const occ of occurrences) {
      if (occ.templateId && !map.has(occ.templateId)) {
        map.set(occ.templateId, occ.title);
      }
    }
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [templates, occurrences]);

  const today = todayDate();
  const now = new Date();
  const classified = useMemo(
    () => classifyChoreOccurrences(occurrences, today, now),
    [occurrences, today],
  );

  const retry = () => {
    setPage(1);
    setProposalPage(1);
    setReloadVersion((value) => value + 1);
  };

  const mutate = async (
    key: string,
    action: (targetWorkspaceId: string) => Promise<unknown>,
    successMessage: string,
  ) => {
    if (pendingRef.current) return;
    const targetWorkspaceId = workspaceId;
    const targetScope = scopeKey;
    pendingRef.current = key;
    setPendingAction(key);
    setActionError(null);
    setNotice(null);
    try {
      await action(targetWorkspaceId);
      if (scopeRef.current !== targetScope) return;
      setNotice(successMessage);
      setPage(1);
      setProposalPage(1);
      setReloadVersion((version) => version + 1);
    } catch (error) {
      if (scopeRef.current === targetScope) {
        const message =
          error instanceof Error
            ? error.message
            : 'The action could not be completed.';
        setActionError(message);
      }
    } finally {
      if (scopeRef.current === targetScope) {
        pendingRef.current = null;
        setPendingAction(null);
      }
    }
  };

  const openTemplateForm = (template?: ChoreTemplate) => {
    setEditingTemplate(template ?? null);
    setTemplateForm(templateFormFrom(template));
    setTemplateRotationIds(
      template?.rotationMembers
        .slice()
        .sort((a, b) => a.position - b.position)
        .map((member) => member.memberId) ?? [],
    );
    setTemplateFormError(null);
    setTemplateModalOpen(true);
  };

  const openProposalForm = () => {
    setProposalForm(templateFormFrom());
    setProposalRotationIds([]);
    setProposalFormError(null);
    setProposalModalOpen(true);
  };

  const openRotationModal = (template: ChoreTemplate) => {
    setRotationTemplate(template);
    setRotationIds(
      template.rotationMembers
        .slice()
        .sort((a, b) => a.position - b.position)
        .map((member) => member.memberId),
    );
  };

  const handleSaveTemplate = async (event: React.FormEvent) => {
    event.preventDefault();
    const validationError = validateChoreFormInput(templateForm);
    if (validationError) {
      setTemplateFormError(validationError);
      return;
    }

    if (editingTemplate) {
      const updatePayload = buildUpdateChoreTemplatePayload(templateForm);
      const rosterChanged = haveRotationMembersChanged(
        editingTemplate,
        templateRotationIds,
      );
      await mutate(
        `template:${editingTemplate.id}`,
        async (id) => {
          await livingService.updateChoreTemplate(
            id,
            editingTemplate.id,
            updatePayload,
          );
          if (rosterChanged) {
            await livingService.replaceChoreRotationMembers(
              id,
              editingTemplate.id,
              templateRotationIds,
            );
          }
          setTemplateModalOpen(false);
        },
        'Chore template updated.',
      );
      return;
    }

    const createPayload = buildCreateChoreTemplatePayload(
      templateForm,
      templateRotationIds,
    );
    await mutate(
      'template:create',
      async (id) => {
        await livingService.createChoreTemplate(id, createPayload);
        setTemplateModalOpen(false);
      },
      'Recurring chore created.',
    );
  };

  const handleSaveProposal = async (event: React.FormEvent) => {
    event.preventDefault();
    const validationError = validateChoreFormInput(proposalForm, {
      requireRotationMembers: true,
      rotationMemberUserIds: proposalRotationIds,
    });
    if (validationError) {
      setProposalFormError(validationError);
      return;
    }

    const payload = buildCreateChoreProposalPayload(
      proposalForm,
      proposalRotationIds,
    );
    await mutate(
      'proposal:create',
      async (id) => {
        await livingService.createChoreProposal(id, payload);
        setProposalModalOpen(false);
      },
      'Chore proposal submitted for Owner review.',
    );
  };

  const saveRoster = async () => {
    if (!rotationTemplate) return;
    await mutate(
      `rotation:${rotationTemplate.id}`,
      async (id) => {
        await livingService.replaceChoreRotationMembers(
          id,
          rotationTemplate.id,
          rotationIds,
        );
        setRotationTemplate(null);
      },
      'Rotation order updated.',
    );
  };

  const confirmCancel = async () => {
    if (!cancelOccurrence) return;
    await mutate(
      `cancel:${cancelOccurrence.id}`,
      async (id) => {
        await livingService.cancelChoreOccurrence(
          id,
          cancelOccurrence.id,
          cancelReason.trim() || undefined,
        );
        setCancelOccurrence(null);
        setCancelReason('');
      },
      'Chore occurrence cancelled.',
    );
  };

  const handleReviewProposal = async (
    proposal: ChoreProposal,
    decision: 'approve' | 'reject',
  ) => {
    if (decision === 'approve') {
      await mutate(
        `proposal:${proposal.id}`,
        async (id) => {
          await livingService.approveChoreProposal(id, proposal.id);
        },
        'Proposal approved and recurring chore created.',
      );
      return;
    }
    await mutate(
      `proposal:${proposal.id}`,
      async (id) => {
        await livingService.rejectChoreProposal(
          id,
          proposal.id,
          rejectReasons[proposal.id]?.trim() || undefined,
        );
      },
      'Proposal rejected.',
    );
  };

  const templateFallbackNames = useMemo(() => {
    if (!editingTemplate) return {};
    return Object.fromEntries(
      editingTemplate.rotationMembers.map((m) => [m.memberId, m.displayName]),
    );
  }, [editingTemplate]);

  const rotationFallbackNames = useMemo(() => {
    if (!rotationTemplate) return {};
    return Object.fromEntries(
      rotationTemplate.rotationMembers.map((m) => [m.memberId, m.displayName]),
    );
  }, [rotationTemplate]);

  if (!canView) {
    return (
      <Card role="alert">
        <h2 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
          Chores are unavailable
        </h2>
        <p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">
          This workspace does not provide household chore access.
        </p>
      </Card>
    );
  }

  const updateFilter = (updates: Partial<ChoreFilters>) => {
    setPage(1);
    setFilters((previous) => ({ ...previous, ...updates }));
  };

  const resetAllFilters = () => {
    setPage(1);
    setFilters(defaultFilters());
  };

  const baseFilters = defaultFilters();
  const filtersAreDefault =
    filters.status === 'ALL' &&
    filters.assignee === 'ALL' &&
    filters.templateId === 'ALL' &&
    filters.fromDate === baseFilters.fromDate &&
    filters.toDate === baseFilters.toDate;

  const isMyView = filters.assignee === 'ME';

  const changeTemplateField = (field: keyof ChoreFormValues, value: string) =>
    setTemplateForm((previous) => ({ ...previous, [field]: value }));

  const changeProposalField = (field: keyof ChoreFormValues, value: string) =>
    setProposalForm((previous) => ({ ...previous, [field]: value }));

  const renderOccurrence = (occurrence: ChoreOccurrence) => {
    const isOpen =
      occurrence.status === 'TODO' || occurrence.status === 'IN_PROGRESS';
    const canComplete = canCompleteChoreOccurrence(
      workspace,
      occurrence,
      currentUserId,
    );
    const canCancel = canCancelChoreOccurrence(workspace, occurrence);
    const events = occurrence.events ?? [];
    const overdue = isChoreOccurrenceOverdue(occurrence, now, today);
    const rowPending =
      pendingAction === `complete:${occurrence.id}` ||
      pendingAction === `cancel:${occurrence.id}`;
    const visualState = overdue
      ? 'overdue'
      : occurrence.status === 'COMPLETED'
        ? 'completed'
        : isOpen && (occurrence.scheduledDate === today || occurrence.dueDate === today)
          ? 'today'
          : isOpen && (occurrence.scheduledDate > today || Boolean(occurrence.dueDate && occurrence.dueDate > today))
            ? 'upcoming'
            : 'neutral';
    const occurrenceTemplate = templates.find((template) => template.id === occurrence.templateId);
    const nextRotationMember = occurrence.status === 'COMPLETED'
      ? occurrenceTemplate?.rotationMembers.find((member) => member.memberId === occurrenceTemplate.nextRotationUserId)
      : undefined;

    return (
      <Card key={occurrence.id} data-chore-state={visualState} className={`chore-state-card chore-state-${visualState} space-y-3`} padding="sm">
        {visualState !== 'neutral' ? (
          <div className={`chore-state-banner chore-banner-${visualState}`} aria-label={`${statusLabel(visualState)} chore: ${occurrence.title}`}>
            <span className="chore-state-icon" aria-hidden="true">{visualState === 'overdue' ? <AlertTriangle className="h-4 w-4" /> : visualState === 'today' ? <CalendarDays className="h-4 w-4" /> : visualState === 'completed' ? <Check className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}</span>
            <div className="chore-banner-copy">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0] sm:text-xl">{occurrence.title}</h3>
                <Badge variant={visualState === 'overdue' ? 'danger' : visualState === 'today' ? 'warning' : visualState === 'completed' ? 'success' : 'info'} size="sm" dot>{visualState === 'today' ? 'Due today' : statusLabel(visualState)}</Badge>
              </div>
              {occurrence.description && <p className="mt-1 text-sm leading-5 text-[#78847C] dark:text-[#B1BDB4]">{occurrence.description}</p>}
              <p className="mt-1 text-sm chore-banner-detail">
                {visualState === 'overdue' ? `Assigned to ${occurrence.assignedUserName || 'a household member'}${occurrence.assignedUserId === currentUserId ? ' (you)' : ''} · scheduled ${displayDate(occurrence.scheduledDate)} · past due ${displayDate(occurrence.dueDate)}${displayDateTime(occurrence.dueAt) ? ` at ${displayDateTime(occurrence.dueAt)}` : ''}`
                  : visualState === 'today' ? `Assigned to ${occurrence.assignedUserName || 'a household member'}${occurrence.assignedUserId === currentUserId ? ' (you)' : ''} · due ${displayDate(occurrence.dueDate)}${displayDateTime(occurrence.dueAt) ? ` at ${displayDateTime(occurrence.dueAt)}` : ''}`
                    : visualState === 'completed' ? `Completed by ${occurrence.completedByName || 'a household member'}${occurrence.completedAt ? ` · ${displayDateTime(occurrence.completedAt)}` : ''} · Next: ${nextRotationMember?.displayName ?? 'rotation not set'} · Scheduled ${displayDate(occurrence.scheduledDate)} · Due ${displayDate(occurrence.dueDate)}`
                      : `Assigned to ${occurrence.assignedUserName || 'a household member'}${occurrence.assignedUserId === currentUserId ? ' (you)' : ''} · due ${displayDate(occurrence.dueDate)}${displayDateTime(occurrence.dueAt) ? ` at ${displayDateTime(occurrence.dueAt)}` : ''}`}
              </p>
            </div>
            <div className="chore-card-pills">
              {occurrence.frequency && <span className="chore-info-pill"><RotateCw className="h-4 w-4" />{occurrence.frequency === 'CUSTOM' ? `Every ${occurrenceTemplate?.customIntervalDays ?? ''} days` : statusLabel(occurrence.frequency)}</span>}
              <span className="chore-info-pill">Turn {occurrence.sequence}{occurrenceTemplate?.rotationMembers?.length ? `/${occurrenceTemplate.rotationMembers.length}` : ''}</span>
              {visualState === 'completed' && <span className="chore-checkmark" aria-label="Completed"><Check className="h-4 w-4" /></span>}
            </div>
          </div>
        ) : <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                {occurrence.title}
              </h3>
              <Badge
                variant={statusVariant(occurrence.status)}
                size="sm"
                dot
              >
                {statusLabel(occurrence.status)}
              </Badge>
              {overdue && (
                <Badge variant="danger" size="sm">
                  Overdue
                </Badge>
              )}
              {occurrence.frequency && (
                <Badge variant="neutral" size="sm">
                  {statusLabel(occurrence.frequency)}
                </Badge>
              )}
            </div>
            {occurrence.description && (
              <p className="mt-1 text-sm leading-5 text-[#78847C] dark:text-[#B1BDB4]">
                {occurrence.description}
              </p>
            )}
          </div>
          <span className="rounded-full bg-[#F3F5F2] px-2.5 py-1 text-xs text-[#59665E] dark:bg-[#1D2A23] dark:text-[#C3CDC5]">Turn {occurrence.sequence}</span>
        </div>}

        {visualState === 'neutral' && <div className="chore-meta-grid grid gap-2 text-xs text-[#59665E] dark:text-[#B1BDB4] sm:grid-cols-2 xl:grid-cols-4">
          <span>
            <Users className="mr-1 inline h-3.5 w-3.5" />
            {occurrence.assignedUserName || 'Unassigned'}
            {occurrence.assignedUserId === currentUserId ? ' (You)' : ''}
          </span>
          <span>
            <CalendarDays className="mr-1 inline h-3.5 w-3.5" />
            Scheduled {displayDate(occurrence.scheduledDate)}
          </span>
          <span>
            <Clock3 className="mr-1 inline h-3.5 w-3.5" />
            Due {displayDate(occurrence.dueDate)}
            {displayDateTime(occurrence.dueAt)
              ? ` · ${displayDateTime(occurrence.dueAt)}`
              : ''}
          </span>
          {occurrence.status === 'COMPLETED' && (
            <span>
              Completed {displayDateTime(occurrence.completedAt)}
              {occurrence.completedByName
                ? ` by ${occurrence.completedByName}`
                : ''}
            </span>
          )}
          {occurrence.status === 'CANCELLED' && (
            <span>
              Cancelled {displayDateTime(occurrence.cancelledAt)}
              {occurrence.cancelledByName
                ? ` by ${occurrence.cancelledByName}`
                : ''}
            </span>
          )}
        </div>}

        {occurrence.status === 'CANCELLED' &&
          occurrence.cancellationReason && (
            <p className="rounded-lg bg-[#F3F5F2] px-3 py-2 text-xs text-[#59665E] dark:bg-[#1D2A23] dark:text-[#B1BDB4]">
              Reason: {occurrence.cancellationReason}
            </p>
          )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E3EAE4] pt-3 dark:border-[#354A3D]">
          <details className="text-xs text-[#59665E] dark:text-[#B1BDB4]">
            <summary className="cursor-pointer select-none font-medium">
              Lifecycle history ({events.length})
            </summary>
            {events.length ? (
              <ul className="mt-2 space-y-1.5">
                {events.map((event) => (
                  <li key={event.id}>
                    {displayDateTime(event.createdAt)} ·{' '}
                    {statusLabel(event.eventType)}
                    {event.actorNameSnapshot
                      ? ` by ${event.actorNameSnapshot}`
                      : ''}
                    {event.note ? ` — ${event.note}` : ''}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2">No lifecycle events recorded.</p>
            )}
          </details>

          <div className="flex items-center gap-2">
            {canComplete && (
              <Button
                size="sm"
                variant="primary"
                disabled={Boolean(pendingAction)}
                isLoading={pendingAction === `complete:${occurrence.id}`}
                icon={<Check className="h-4 w-4" />}
                onClick={() =>
                  void mutate(
                    `complete:${occurrence.id}`,
                    async (id) => {
                      await livingService.completeChoreOccurrence(
                        id,
                        occurrence.id,
                      );
                      await refreshWorkspaceMembers?.().catch((): void => undefined);
                    },
                    'Chore marked complete.',
                  )
                }
              >
                Complete
              </Button>
            )}
            {canCancel && isOpen && (
              <Button
                size="sm"
                variant="outline"
                disabled={Boolean(pendingAction)}
                onClick={() => {
                  setCancelOccurrence(occurrence);
                  setCancelReason('');
                }}
              >
                Cancel occurrence
              </Button>
            )}
            {rowPending && pendingAction !== `complete:${occurrence.id}` && (
              <Loader2
                className="h-4 w-4"
                aria-label="Updating occurrence"
              />
            )}
          </div>
        </div>
      </Card>
    );
  };

  const renderOccurrenceSection = (
    title: string,
    list: ChoreOccurrence[],
    empty: string,
    badgeVariant: 'danger' | 'neutral' | 'success' | 'warning' = 'neutral',
  ) => (
    <section className="space-y-3" key={title}>
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-[#202B25] dark:text-[#F1F4F0]">
          {title}
        </h3>
        <Badge variant={badgeVariant} size="sm">
          {list.length}
        </Badge>
      </div>
      {list.length ? (
        <div className="space-y-3">{list.map(renderOccurrence)}</div>
      ) : (
        <Card padding="sm" className="text-sm text-[#78847C] dark:text-[#B1BDB4]">
          {empty}
        </Card>
      )}
    </section>
  );

  const hasMoreOccurrences =
    data.pagination.page < data.pagination.totalPages;
  const hasMoreProposals =
    data.proposalsPagination.page < data.proposalsPagination.totalPages;
  const pendingProposalCount = proposals.filter((proposal) => proposal.status === 'PENDING').length;

  return (
    <div className="chore-page space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {!embedded && (
            <p className="text-xs font-semibold uppercase tracking-widest text-[#78847C] dark:text-[#B1BDB4]">
              Recurring chores
            </p>
          )}
          {embedded ? (
            <h2 className="text-lg font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
              Recurring Chores
            </h2>
          ) : (
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
              Household Chores
            </h1>
          )}
          <p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">
            Scheduled rotations, daily completion, and household history for{' '}
            {workspace?.name}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canSubmitProposal && (
            <Button
              variant="outline"
              icon={<Sparkles className="h-4 w-4" />}
              onClick={openProposalForm}
            >
              Suggest a chore
            </Button>
          )}
          {canManageTemplates && (
            <Button
              variant="primary"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => openTemplateForm()}
            >
              Add Chore
            </Button>
          )}
        </div>
      </header>

      <section aria-label="Recurring chores overview" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Active rotations', value: templates.filter((item) => item.state === 'ACTIVE').length, icon: <RotateCw className="h-4 w-4" /> },
          { label: 'Due today', value: classified.today.length, icon: <CalendarDays className="h-4 w-4" /> },
          { label: 'Needs attention', value: classified.overdue.length, icon: <AlertTriangle className="h-4 w-4" /> },
          { label: canManageTemplates ? 'Pending proposals' : 'Completed', value: canManageTemplates ? pendingProposalCount : classified.history.filter((item) => item.status === 'COMPLETED').length, icon: canManageTemplates ? <Sparkles className="h-4 w-4" /> : <Check className="h-4 w-4" /> },
        ].map((item) => (
          <Card key={item.label} padding="sm" className="flex items-center gap-3 border-[#E3EAE4] dark:border-[#354A3D]">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F0EA] text-[#234B3A] dark:bg-[#26372E] dark:text-[#C8DCCB]">{item.icon}</span>
            <span className="min-w-0"><span className="block text-xl font-bold leading-tight text-[#202B25] dark:text-[#F1F4F0]">{item.value}</span><span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">{item.label}</span></span>
          </Card>
        ))}
      </section>

      {notice && (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          {notice}
        </p>
      )}
      {actionError && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"
        >
          {actionError}
        </p>
      )}

      {/* Occurrence Schedule Card */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
              {isMyView
                ? 'My assigned chores & rotation turns'
                : 'Household occurrence schedule'}
            </h2>
            <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
              {isMyView
                ? 'Your open assignments, overdue turns, upcoming dates, and personal history.'
                : 'Today’s turns, overdue chores, upcoming assignments, and completion/cancellation history.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Schedule view scope"
              className="inline-flex rounded-xl border border-[#E3EAE4] bg-[#F3F5F2] p-1 dark:border-[#354A3D] dark:bg-[#1D2A23]"
            >
              <button
                type="button"
                onClick={() => updateFilter({ assignee: 'ALL' })}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  !isMyView
                    ? 'bg-[#234B3A] text-white dark:bg-[#8FAF9A] dark:text-[#18231E]'
                    : 'text-[#59665E] hover:text-[#202B25] dark:text-[#B1BDB4] dark:hover:text-[#F1F4F0]'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Household
              </button>
              <button
                type="button"
                onClick={() => updateFilter({ assignee: 'ME' })}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isMyView
                    ? 'bg-[#234B3A] text-white dark:bg-[#8FAF9A] dark:text-[#18231E]'
                    : 'text-[#59665E] hover:text-[#202B25] dark:text-[#B1BDB4] dark:hover:text-[#F1F4F0]'
                }`}
              >
                <User className="h-3.5 w-3.5" />
                My Chores
              </button>
            </div>

            {!filtersAreDefault && (
              <Button
                variant="ghost"
                size="sm"
                icon={<Filter className="h-3.5 w-3.5" />}
                onClick={resetAllFilters}
              >
                Reset filters
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={retry}
              disabled={occurrenceState === 'loading'}
              icon={<RotateCw className="h-4 w-4" />}
            >
              Refresh
            </Button>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <Input
            label="From date"
            type="date"
            value={filters.fromDate}
            onChange={(event) =>
              updateFilter({ fromDate: event.target.value })
            }
          />
          <Input
            label="To date"
            type="date"
            value={filters.toDate}
            onChange={(event) => updateFilter({ toDate: event.target.value })}
          />
          <Select
            label="Status"
            value={filters.status}
            onChange={(event) =>
              updateFilter({
                status: event.target.value as ChoreFilters['status'],
              })
            }
          >
            <option value="ALL">All statuses</option>
            <option value="TODO">To do</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
          <Select
            label="Assignee"
            value={filters.assignee}
            onChange={(event) =>
              updateFilter({ assignee: event.target.value })
            }
          >
            <option value="ALL">All members</option>
            <option value="ME">Me</option>
            {eligibleMembers.map((member) => (
              <option key={member.userId} value={member.userId}>
                {personLabel(member)}
              </option>
            ))}
          </Select>
          <Select
            label="Chore template"
            value={filters.templateId}
            onChange={(event) =>
              updateFilter({ templateId: event.target.value })
            }
          >
            <option value="ALL">All chores</option>
            {templateOptions.map((template) => (
              <option key={template.id} value={template.id}>
                {template.title}
              </option>
            ))}
          </Select>
        </div>

        {filters.fromDate &&
          filters.toDate &&
          filters.fromDate > filters.toDate && (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              From date must be on or before To date.
            </p>
          )}

        {occurrenceState === 'success' && occurrences.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-[#F3F5F2] px-3 py-2.5 dark:bg-[#1D2A23]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">
                Overdue
              </p>
              <p className="mt-0.5 text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">
                {classified.overdue.length}
              </p>
            </div>
            <div className="rounded-xl bg-[#F3F5F2] px-3 py-2.5 dark:bg-[#1D2A23]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">
                Today
              </p>
              <p className="mt-0.5 text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">
                {classified.today.length}
              </p>
            </div>
            <div className="rounded-xl bg-[#F3F5F2] px-3 py-2.5 dark:bg-[#1D2A23]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">
                Upcoming
              </p>
              <p className="mt-0.5 text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">
                {classified.upcoming.length}
              </p>
            </div>
            <div className="rounded-xl bg-[#F3F5F2] px-3 py-2.5 dark:bg-[#1D2A23]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">
                History
              </p>
              <p className="mt-0.5 text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">
                {classified.history.length}
              </p>
            </div>
          </div>
        )}

        {occurrenceState !== 'success' && occurrences.length === 0 ? (
          <LoadMessage
            state={occurrenceState}
            label="household chores"
            retry={retry}
          />
        ) : occurrences.length === 0 ? (
          <p className="rounded-xl bg-[#F3F5F2] p-6 text-center text-sm text-[#78847C] dark:bg-[#1D2A23] dark:text-[#B1BDB4]">
            {isMyView
              ? 'No chores are assigned to you for this date range and filter set.'
              : templatesState === 'success' &&
                  templates.some((t) => t.state === 'ACTIVE')
                ? 'No chore occurrences have been generated in this date range yet. Active templates generate occurrences when the household scheduler runs.'
                : 'No chore occurrences match this date range and filters.'}
          </p>
        ) : (
          <div className="space-y-6">
            {classified.overdue.length > 0 &&
              renderOccurrenceSection(
                'Overdue chores',
                classified.overdue,
                'No overdue chores.',
                'danger',
              )}
            {renderOccurrenceSection(
              'Today’s scheduled chores',
              classified.today,
              'No chores are scheduled or due today.',
            )}
            {renderOccurrenceSection(
              'Upcoming turns',
              classified.upcoming,
              'No upcoming open turns in this date range.',
            )}
            {renderOccurrenceSection(
              'Completion & cancellation history',
              classified.history,
              'No completed or cancelled chores in this date range.',
              'success',
            )}
            {classified.other.length > 0 &&
              renderOccurrenceSection(
                'Other open occurrences',
                classified.other,
                'No other occurrences.',
              )}
          </div>
        )}

        {occurrences.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E3EAE4] pt-3 text-xs text-[#78847C] dark:border-[#354A3D] dark:text-[#B1BDB4]">
            <span>
              Showing {occurrences.length} of {data.pagination.total}{' '}
              occurrence{data.pagination.total === 1 ? '' : 's'}
            </span>
            {hasMoreOccurrences && (
              <Button
                variant="outline"
                size="sm"
                isLoading={occurrenceState === 'loading'}
                disabled={occurrenceState === 'loading'}
                onClick={() => setPage((previous) => previous + 1)}
              >
                Load more occurrences
              </Button>
            )}
          </div>
        )}
      </Card>

      {/* Owner Template & Rotation Management */}
      {canManageTemplates && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                Recurring chore templates
              </h2>
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                Manage schedules and ordered Owner/Roommate rotations.
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={retry}>
              Refresh templates
            </Button>
          </div>

          {templatesState !== 'success' ? (
            <LoadMessage
              state={templatesState}
              label="chore templates"
              retry={retry}
            />
          ) : templates.length === 0 ? (
            <p className="rounded-xl bg-[#F3F5F2] p-5 text-sm text-[#78847C] dark:bg-[#1D2A23] dark:text-[#B1BDB4]">
              No recurring chores yet. Create a template to begin a rotation.
            </p>
          ) : (
            <div className="grid gap-3 xl:grid-cols-2">
              {templates.map((template) => {
                const nextMember = template.rotationMembers.find(
                  (m) => m.memberId === template.nextRotationUserId,
                );
                const currentOccurrence = occurrences.find((item) => item.templateId === template.id && (item.status === 'TODO' || item.status === 'IN_PROGRESS'));
                return (
                  <div
                    key={template.id}
                    className="chore-template-card flex min-w-0 flex-col justify-between gap-3 rounded-2xl border border-[#E3EAE4] bg-white p-3 shadow-sm dark:border-[#354A3D] dark:bg-[#202E27] sm:p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                            {template.title}
                          </h3>
                          <Badge
                            variant={statusVariant(template.state)}
                            size="sm"
                          >
                            {statusLabel(template.state)}
                          </Badge>
                          <Badge variant="neutral" size="sm">
                            {template.frequency === 'CUSTOM'
                              ? `Every ${template.customIntervalDays} days`
                              : statusLabel(template.frequency)}
                          </Badge>
                        </div>
                        {template.description && (
                          <p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">
                            {template.description}
                          </p>
                        )}
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <div className="chore-rotation-detail rounded-xl bg-[#F3F5F2] p-2.5 dark:bg-[#1D2A23]">
                            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">Current turn</span>
                            <span className="mt-1 block text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">{currentOccurrence?.assignedUserName ?? 'No open turn'}</span>
                            {currentOccurrence && <span className="mt-0.5 block text-xs text-[#78847C] dark:text-[#B1BDB4]">Due {displayDate(currentOccurrence.dueDate)}</span>}
                          </div>
                          <div className="chore-rotation-detail rounded-xl bg-[#E8F0EA] p-2.5 dark:bg-[#26372E]">
                            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#59665E] dark:text-[#B1BDB4]">Next in rotation</span>
                            <span className="mt-1 block text-sm font-semibold text-[#234B3A] dark:text-[#C8DCCB]">{nextMember?.displayName ?? 'Rotation not set'}</span>
                            {nextMember && <span className="mt-0.5 block text-xs text-[#59665E] dark:text-[#B1BDB4]">Position {nextMember.position} · after current turn</span>}
                          </div>
                        </div>
                        <p className="mt-3 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                          Starts {displayDate(template.startDate)}
                          {template.endDate
                            ? ` · Ends ${displayDate(template.endDate)}`
                            : ''}
                          {' · '}Due offset {template.dueOffsetDays} day(s) ·{' '}
                          {template.occurrenceCount} occurrence(s)
                          {nextMember
                            ? ` · Next turn: ${nextMember.displayName}`
                            : ''}
                        </p>
                        <div className="chore-rotation-order mt-2 flex flex-wrap items-center gap-1">
                          <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">Rotation order</span>
                          {template.rotationMembers.map((member) => (
                            <span
                              key={member.memberId}
                              className={`rounded-full px-2.5 py-1 text-xs ${
                                member.memberId === template.nextRotationUserId
                                  ? 'bg-[#234B3A] text-white dark:bg-[#8FAF9A] dark:text-[#18231E]'
                                  : 'bg-[#E8F0EA] text-[#234B3A] dark:bg-[#26372E] dark:text-[#C8DCCB]'
                              }`}
                            >
                              {member.position}. {member.displayName}{member.memberId === template.nextRotationUserId ? ' · next' : ''}
                            </span>
                          ))}
                          {template.rotationMembers.length === 0 && (
                            <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                              No rotation members; this template is paused.
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {template.state !== 'ARCHIVED' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Edit ${template.title}`}
                            onClick={() => openTemplateForm(template)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                        {template.state !== 'ARCHIVED' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openRotationModal(template)}
                          >
                            {template.rotationMembers.length
                              ? 'Manage rotation'
                              : 'Add rotation members'}
                          </Button>
                        )}
                        {template.state === 'ACTIVE' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={Boolean(pendingAction)}
                            isLoading={
                              pendingAction === `pause:${template.id}`
                            }
                            onClick={() =>
                              void mutate(
                                `pause:${template.id}`,
                                async (id) => {
                                  await livingService.pauseChoreTemplate(
                                    id,
                                    template.id,
                                  );
                                },
                                'Template paused.',
                              )
                            }
                          >
                            <Pause className="mr-1 h-3.5 w-3.5" />
                            Pause
                          </Button>
                        )}
                        {template.state === 'PAUSED' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={Boolean(pendingAction)}
                            isLoading={
                              pendingAction === `resume:${template.id}`
                            }
                            onClick={() =>
                              void mutate(
                                `resume:${template.id}`,
                                async (id) => {
                                  await livingService.resumeChoreTemplate(
                                    id,
                                    template.id,
                                  );
                                },
                                'Template resumed.',
                              )
                            }
                          >
                            <RotateCcw className="mr-1 h-3.5 w-3.5" />
                            Resume
                          </Button>
                        )}
                        {template.state !== 'ARCHIVED' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Archive ${template.title}`}
                            disabled={Boolean(pendingAction)}
                            onClick={() => setArchiveTemplate(template)}
                          >
                            <Archive className="h-4 w-4 text-[#78847C]" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* Chore Proposals Section */}
      {canSubmitProposal && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                Chore proposals
              </h2>
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                Suggestions stay separate from active chore templates until an
                Owner approves them.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Select
                aria-label="Proposal status"
                value={proposalStatusFilter}
                onChange={(event) => {
                  setProposalPage(1);
                  setProposalStatusFilter(
                    event.target.value as 'ALL' | ChoreProposalStatus,
                  );
                }}
              >
                <option value="ALL">All statuses</option>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
              </Select>
              <Button size="sm" variant="ghost" onClick={retry}>
                Refresh
              </Button>
            </div>
          </div>

          {proposalsState !== 'success' && proposals.length === 0 ? (
            <LoadMessage
              state={proposalsState}
              label="chore proposals"
              retry={retry}
            />
          ) : proposals.length === 0 ? (
            <p className="rounded-xl bg-[#F3F5F2] p-5 text-sm text-[#78847C] dark:bg-[#1D2A23] dark:text-[#B1BDB4]">
              No proposals match this status.
            </p>
          ) : (
            <div className="space-y-3">
              {proposals.map((proposal) => (
                <div
                  key={proposal.id}
                  className="chore-proposal-card rounded-xl border border-[#E3EAE4] p-3 dark:border-[#354A3D]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                          {proposal.title}
                        </h3>
                        <Badge
                          variant={statusVariant(proposal.status)}
                          size="sm"
                        >
                          {statusLabel(proposal.status)}
                        </Badge>
                      </div>
                      {proposal.description && (
                        <p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">
                          {proposal.description}
                        </p>
                      )}
                      <p className="mt-2 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                        Proposed by{' '}
                        {proposal.proposer?.fullName ??
                          proposal.proposerNameSnapshot ??
                          'Former member'}{' '}
                        ·{' '}
                        {proposal.frequency === 'CUSTOM'
                          ? `Every ${proposal.customIntervalDays} days`
                          : statusLabel(proposal.frequency)}{' '}
                        · Starts {displayDate(proposal.startDate)}
                        {proposal.endDate
                          ? ` · Ends ${displayDate(proposal.endDate)}`
                          : ''}
                        {' · '}Due offset {proposal.dueOffsetDays} day(s)
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {proposal.proposedRotationMembers.map(
                          (member, index) => (
                            <span
                              key={member.userId}
                              className="rounded-full bg-[#F3F5F2] px-2.5 py-1 text-xs text-[#59665E] dark:bg-[#1D2A23] dark:text-[#B1BDB4]"
                            >
                              {index + 1}. {member.displayName}
                              {member.active ? '' : ' · no longer active'}
                            </span>
                          ),
                        )}
                      </div>
                      {proposal.reviewedAt && (
                        <p className="mt-2 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                          Reviewed {displayDateTime(proposal.reviewedAt)} by{' '}
                          {proposal.reviewer?.fullName ??
                            proposal.reviewerNameSnapshot ??
                            'Former member'}
                        </p>
                      )}
                      {proposal.rejectionReason && (
                        <p className="mt-1 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
                          Feedback: {proposal.rejectionReason}
                        </p>
                      )}
                      {proposal.approvedTemplate && (
                        <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-300">
                          Created template: {proposal.approvedTemplate.title} (
                          {statusLabel(proposal.approvedTemplate.state)})
                        </p>
                      )}
                    </div>

                    {canReviewProposals && proposal.status === 'PENDING' && (
                      <div className="flex min-w-[220px] flex-col gap-2">
                        <textarea
                          aria-label={`Rejection reason for ${proposal.title}`}
                          placeholder="Optional feedback for rejection"
                          maxLength={500}
                          value={rejectReasons[proposal.id] ?? ''}
                          onChange={(event) =>
                            setRejectReasons((current) => ({
                              ...current,
                              [proposal.id]: event.target.value,
                            }))
                          }
                          className="rounded-lg border border-[#E3EAE4] bg-white p-2 text-xs text-[#202B25] dark:border-[#354A3D] dark:bg-[#26372E] dark:text-[#F1F4F0]"
                          rows={2}
                        />
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            disabled={Boolean(pendingAction)}
                            isLoading={
                              pendingAction === `proposal:${proposal.id}`
                            }
                            onClick={() =>
                              void handleReviewProposal(proposal, 'approve')
                            }
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={Boolean(pendingAction)}
                            onClick={() =>
                              void handleReviewProposal(proposal, 'reject')
                            }
                          >
                            Reject
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {hasMoreProposals && (
            <div className="flex justify-center pt-2">
              <Button
                size="sm"
                variant="outline"
                isLoading={proposalsState === 'loading'}
                disabled={proposalsState === 'loading'}
                onClick={() => setProposalPage((previous) => previous + 1)}
              >
                Load more proposals
              </Button>
            </div>
          )}
        </Card>
      )}

      {/* Create / Edit Template Modal */}
      <Modal
        isOpen={templateModalOpen}
        onClose={() => pendingAction === null && setTemplateModalOpen(false)}
        title={
          editingTemplate ? 'Edit recurring chore' : 'Create recurring chore'
        }
        description="Changes apply to future generated occurrences; historical occurrences remain unchanged."
        size="lg"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => void handleSaveTemplate(event)}
        >
          <Input
            label="Chore title"
            value={templateForm.title}
            minLength={2}
            maxLength={100}
            required
            onChange={(event) =>
              changeTemplateField('title', event.target.value)
            }
          />
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">
            Description
            <textarea
              value={templateForm.description}
              maxLength={500}
              rows={3}
              onChange={(event) =>
                changeTemplateField('description', event.target.value)
              }
              className="mt-1.5 w-full rounded-xl border border-[#E3EAE4] bg-white p-3 text-sm font-normal normal-case text-[#202B25] dark:border-[#354A3D] dark:bg-[#26372E] dark:text-[#F1F4F0]"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Frequency"
              value={templateForm.frequency}
              onChange={(event) =>
                changeTemplateField(
                  'frequency',
                  event.target.value as RecurringChoreFrequency,
                )
              }
            >
              <option value="DAILY">Daily</option>
              <option value="WEEKLY">Weekly</option>
              <option value="CUSTOM">Custom interval</option>
            </Select>
            {templateForm.frequency === 'CUSTOM' && (
              <Input
                label="Every (days)"
                type="number"
                min="1"
                max="365"
                value={templateForm.customIntervalDays}
                required
                onChange={(event) =>
                  changeTemplateField('customIntervalDays', event.target.value)
                }
              />
            )}
            <Input
              label="Start date"
              type="date"
              value={templateForm.startDate}
              required
              onChange={(event) =>
                changeTemplateField('startDate', event.target.value)
              }
            />
            <Input
              label="End date (optional)"
              type="date"
              value={templateForm.endDate}
              onChange={(event) =>
                changeTemplateField('endDate', event.target.value)
              }
            />
            <div>
              <Input
                label="Due offset (days)"
                type="number"
                min="0"
                max="365"
                value={templateForm.dueOffsetDays}
                onChange={(event) =>
                  changeTemplateField('dueOffsetDays', event.target.value)
                }
              />
              <p className="mt-1 text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
                Days after scheduled date (deadline at 23:59 in household timezone).
              </p>
            </div>
          </div>
          <ChoreMemberPicker
            members={members}
            selectedIds={templateRotationIds}
            onChange={setTemplateRotationIds}
            fallbackNames={templateFallbackNames}
            label={
              editingTemplate
                ? 'Ordered rotation members'
                : 'Initial ordered rotation members (optional)'
            }
          />
          {templateFormError && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">
              {templateFormError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={Boolean(pendingAction)}
              onClick={() => setTemplateModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={Boolean(pendingAction)}
              isLoading={pendingAction?.startsWith('template:')}
            >
              {editingTemplate ? 'Save changes' : 'Create chore'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create Proposal Modal */}
      <Modal
        isOpen={proposalModalOpen}
        onClose={() => pendingAction === null && setProposalModalOpen(false)}
        title="Suggest a recurring chore"
        description="An Owner reviews your suggestion before it becomes an active chore."
        size="lg"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => void handleSaveProposal(event)}
        >
          <Input
            label="Chore title"
            value={proposalForm.title}
            minLength={2}
            maxLength={100}
            required
            onChange={(event) =>
              changeProposalField('title', event.target.value)
            }
          />
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">
            Description
            <textarea
              value={proposalForm.description}
              maxLength={500}
              rows={3}
              onChange={(event) =>
                changeProposalField('description', event.target.value)
              }
              className="mt-1.5 w-full rounded-xl border border-[#E3EAE4] bg-white p-3 text-sm font-normal normal-case text-[#202B25] dark:border-[#354A3D] dark:bg-[#26372E] dark:text-[#F1F4F0]"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Frequency"
              value={proposalForm.frequency}
              onChange={(event) =>
                changeProposalField(
                  'frequency',
                  event.target.value as RecurringChoreFrequency,
                )
              }
            >
              <option value="DAILY">Daily</option>
              <option value="WEEKLY">Weekly</option>
              <option value="CUSTOM">Custom interval</option>
            </Select>
            {proposalForm.frequency === 'CUSTOM' && (
              <Input
                label="Every (days)"
                type="number"
                min="1"
                max="365"
                value={proposalForm.customIntervalDays}
                required
                onChange={(event) =>
                  changeProposalField('customIntervalDays', event.target.value)
                }
              />
            )}
            <Input
              label="Start date"
              type="date"
              value={proposalForm.startDate}
              required
              onChange={(event) =>
                changeProposalField('startDate', event.target.value)
              }
            />
            <Input
              label="End date (optional)"
              type="date"
              value={proposalForm.endDate}
              onChange={(event) =>
                changeProposalField('endDate', event.target.value)
              }
            />
            <div>
              <Input
                label="Due offset (days)"
                type="number"
                min="0"
                max="365"
                value={proposalForm.dueOffsetDays}
                onChange={(event) =>
                  changeProposalField('dueOffsetDays', event.target.value)
                }
              />
              <p className="mt-1 text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
                Days after scheduled date (deadline at 23:59 in household timezone).
              </p>
            </div>
          </div>
          <ChoreMemberPicker
            members={members}
            selectedIds={proposalRotationIds}
            onChange={setProposalRotationIds}
            label="Proposed ordered rotation members"
          />
          {proposalFormError && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">
              {proposalFormError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={Boolean(pendingAction)}
              onClick={() => setProposalModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={Boolean(pendingAction)}
              isLoading={pendingAction === 'proposal:create'}
            >
              Submit proposal
            </Button>
          </div>
        </form>
      </Modal>

      {/* Rotation Order Modal */}
      <Modal
        isOpen={Boolean(rotationTemplate)}
        onClose={() => pendingAction === null && setRotationTemplate(null)}
        title="Manage rotation order"
        description="Adding, removing, or moving members affects future turns only."
        size="md"
      >
        <div className="space-y-4">
          <ChoreMemberPicker
            members={members}
            selectedIds={rotationIds}
            onChange={setRotationIds}
            fallbackNames={rotationFallbackNames}
            label="Rotation roster"
          />
          {!rotationIds.length && (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Saving an empty rotation pauses the template.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              disabled={Boolean(pendingAction)}
              onClick={() => setRotationTemplate(null)}
            >
              Close
            </Button>
            <Button
              onClick={() => void saveRoster()}
              disabled={Boolean(pendingAction)}
              isLoading={pendingAction?.startsWith('rotation:')}
            >
              Save rotation
            </Button>
          </div>
        </div>
      </Modal>

      {/* Cancel Occurrence Modal */}
      <Modal
        isOpen={Boolean(cancelOccurrence)}
        onClose={() => pendingAction === null && setCancelOccurrence(null)}
        title="Cancel chore occurrence"
        description="This preserves the occurrence and its lifecycle history."
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#202B25] dark:text-[#F1F4F0]">
            Cancel <strong>{cancelOccurrence?.title}</strong>? This action
            cannot be undone.
          </p>
          <Input
            label="Reason (optional)"
            maxLength={500}
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              disabled={Boolean(pendingAction)}
              onClick={() => setCancelOccurrence(null)}
            >
              Keep chore
            </Button>
            <Button
              variant="danger"
              disabled={Boolean(pendingAction)}
              isLoading={pendingAction?.startsWith('cancel:')}
              onClick={() => void confirmCancel()}
            >
              Confirm cancellation
            </Button>
          </div>
        </div>
      </Modal>

      {/* Archive Template Modal */}
      <Modal
        isOpen={Boolean(archiveTemplate)}
        onClose={() => pendingAction === null && setArchiveTemplate(null)}
        title="Archive recurring chore"
        description="Archived templates preserve their completed and in-progress history."
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#202B25] dark:text-[#F1F4F0]">
            Archive <strong>{archiveTemplate?.title}</strong>? It will no longer
            generate future occurrences.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              disabled={Boolean(pendingAction)}
              onClick={() => setArchiveTemplate(null)}
            >
              Keep active
            </Button>
            <Button
              variant="danger"
              disabled={Boolean(pendingAction)}
              isLoading={pendingAction?.startsWith('archive:')}
              onClick={() => {
                if (archiveTemplate) {
                  void mutate(
                    `archive:${archiveTemplate.id}`,
                    async (id) => {
                      await livingService.archiveChoreTemplate(
                        id,
                        archiveTemplate.id,
                      );
                      setArchiveTemplate(null);
                    },
                    'Template archived.',
                  );
                }
              }}
            >
              Confirm archive
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export const LivingChoresPage: React.FC = () => <LivingChoresSection />;
