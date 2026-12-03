import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Home,
  CheckSquare,
  ShoppingCart,
  Users,
  Receipt,
  Scale,
  ArrowRight,
  Plus,
  CheckCircle2,
  TrendingUp,
  PieChart,
  Bell,
  Settings,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { StatCard } from '../../components/ui/StatCard';
import { useData } from '../../contexts/DataContext';

export const LivingDashboardPage: React.FC = () => {
  const {
    currentUser,
    activeWorkspace,
    members,
    tasks,
    updateTaskStatus,
    shoppingList,
    toggleShoppingItem,
    expenses,
    settlements,
    bills,
  } = useData();
  const navigate = useNavigate();

  const role = activeWorkspace?.role ?? 'MEMBER';
  const isOwner = role === 'WORKSPACE_OWNER';
  const isManager = role === 'WORKSPACE_MANAGER';
  const isRoommate = role === 'ROOMMATE';
  const canManage = activeWorkspace?.permissions?.includes('members:view') === true;
  const canCreateExpense = activeWorkspace?.permissions?.includes('expenses:create') === true;

  // Personal data filtered for roommate
  const myMember = members.find((m) => m.userId === currentUser.id);
  const myTasks = tasks.filter(
    (t) => myMember && (t.assignedToId === myMember.id || t.assignedToId === myMember.userId)
  );
  const pendingShopping = shoppingList.filter((s) => !s.purchased);
  const totalExpensesThisMonth = expenses.reduce((acc, curr) => acc + curr.amount, 0);

  // For roommate: personal settlement balance
  const myDebts = settlements.filter(
    (s) => s.status !== 'CONFIRMED' && myMember && s.fromMemberId === myMember.id
  );
  const myDebtTotal = myDebts.reduce((acc, s) => acc + s.amount, 0);

  const upcomingBills = bills.filter((b) => b.status !== 'PAID').slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-gradient-to-r from-[#234B3A] to-[#346550] text-white shadow-sm relative overflow-hidden">
        <div className="space-y-1.5 relative z-10">
          <div className="flex items-center gap-2">
            <span className="text-xl">🏡</span>
            <Badge variant="accent" size="sm">
              {activeWorkspace?.name}
            </Badge>
            <Badge variant="neutral" size="sm">
              {role === 'WORKSPACE_OWNER' ? 'Owner' : role === 'WORKSPACE_MANAGER' ? 'Manager' : role === 'ROOMMATE' ? 'Roommate' : role === 'RESIDENT' ? 'Resident' : 'Member'}
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Welcome home, {currentUser.name.split(' ')[0]}!
          </h1>
          <p className="text-xs text-[#E7EFE8]/80 max-w-lg">
            {canManage
              ? `Managing ${activeWorkspace.name} · ${members.length} roommate${members.length !== 1 ? 's' : ''} · ${tasks.filter(t => t.status !== 'COMPLETED').length} active chores`
              : `${myTasks.filter(t => t.status !== 'COMPLETED').length} chores assigned · ${pendingShopping.length} items to restock · ${upcomingBills.length} upcoming bills`
            }
          </p>
        </div>

        <div className="flex items-center gap-2.5 relative z-10">
          {canCreateExpense && <Button
            variant="accent"
            size="sm"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => navigate('/app/living/expenses')}
          >
            Log Expense
          </Button>}
          {canManage && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate('/app/living/members')}
            >
              Manage Members
            </Button>
          )}
        </div>

        <div className="absolute -right-8 -bottom-12 w-48 h-48 rounded-full bg-white/5 pointer-events-none" />
      </div>

      {/* ── OWNER / MANAGER: Full household overview ── */}
      {canManage && (
        <>
          {/* Metric Cards Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Active Chores"
              value={tasks.filter((t) => t.status !== 'COMPLETED').length}
              subtitle={`${myTasks.filter((t) => t.status !== 'COMPLETED').length} assigned to you`}
              icon={<CheckSquare className="w-5 h-5" />}
            />
            <StatCard
              title="Household Expenses"
              value={`$${totalExpensesThisMonth.toFixed(2)}`}
              subtitle="Current billing cycle"
              icon={<Receipt className="w-5 h-5" />}
            />
            <StatCard
              title="Pantry Items Needed"
              value={pendingShopping.length}
              subtitle={`${pendingShopping.filter((s) => s.urgent).length} marked urgent`}
              icon={<ShoppingCart className="w-5 h-5" />}
            />
            <StatCard
              title="Household Members"
              value={members.length}
              subtitle={activeWorkspace.name}
              icon={<Users className="w-5 h-5" />}
            />
          </div>

          {/* Main Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              {/* Chore Rotation */}
              <Card padding="none" className="overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckSquare className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                    <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                      Chore Rotation & Schedule
                    </h2>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => navigate('/app/living/tasks')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                    All Tasks
                  </Button>
                </div>
                <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                  {tasks.slice(0, 5).map((task) => (
                    <div key={task.id} className="p-4 flex items-center justify-between gap-4 hover:bg-black/[0.01] dark:hover:bg-white/[0.01]">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <button
                          onClick={() => updateTaskStatus(task.id, task.status === 'COMPLETED' ? 'TODO' : 'COMPLETED')}
                          className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 ${task.status === 'COMPLETED' ? 'bg-[#234B3A] border-[#234B3A] text-white dark:bg-[#8FAF9A] dark:border-[#8FAF9A] dark:text-[#18231E]' : 'border-[#78847C]/40 hover:border-[#234B3A]'}`}
                        >
                          {task.status === 'COMPLETED' && <CheckCircle2 className="w-3.5 h-3.5" />}
                        </button>
                        <div className="min-w-0">
                          <p className={`text-sm font-semibold truncate ${task.status === 'COMPLETED' ? 'line-through text-[#78847C] dark:text-[#B1BDB4]' : 'text-[#202B25] dark:text-[#F1F4F0]'}`}>
                            {task.title}
                          </p>
                          <div className="flex items-center gap-2 text-xs text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
                            <span className="font-medium text-[#234B3A] dark:text-[#8FAF9A]">{task.area}</span>
                            <span>•</span>
                            <span>Due {task.dueDate}</span>
                            <span>•</span>
                            <span className="text-[#D9A66F] font-semibold">{task.points} pts</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <img src={task.assignedAvatar} alt={task.assignedToName} className="w-7 h-7 rounded-full object-cover border border-[#E3EAE4] dark:border-[#354A3D]" title={`Assigned to ${task.assignedToName}`} />
                        <Badge variant={task.status === 'COMPLETED' ? 'success' : task.status === 'IN_PROGRESS' ? 'warning' : 'neutral'} size="sm">
                          {task.status === 'IN_PROGRESS' ? 'In Progress' : task.status}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Recent Shared Expenses */}
              <Card padding="none" className="overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Receipt className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                    <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                      Recent Shared Expenses & Splits
                    </h2>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => navigate('/app/living/expenses')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                    Open Ledger
                  </Button>
                </div>
                <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                  {expenses.slice(0, 3).map((exp) => (
                    <div key={exp.id} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">{exp.title}</h3>
                        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
                          Paid by <span className="font-medium text-[#202B25] dark:text-[#F1F4F0]">{exp.paidByName}</span> · {exp.date} · Split across {exp.splitWith.length} roommates
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-extrabold text-[#202B25] dark:text-[#F1F4F0]">${exp.amount.toFixed(2)}</p>
                        <Badge variant="primary" size="sm">{exp.category}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            {/* Right col: Shopping & Roommate Roster */}
            <div className="space-y-6">
              <Card padding="none" className="overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShoppingCart className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                    <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Shared Pantry Restock</h2>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => navigate('/app/living/shopping')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                    Pantry List
                  </Button>
                </div>
                <div className="p-3 divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                  {shoppingList.slice(0, 6).map((item) => (
                    <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input type="checkbox" checked={item.purchased} onChange={() => toggleShoppingItem(item.id)} className="w-4 h-4 text-[#234B3A] rounded border-[#E3EAE4] focus:ring-[#234B3A]" />
                        <div className="min-w-0">
                          <p className={`text-xs font-semibold truncate ${item.purchased ? 'line-through text-[#78847C] dark:text-[#B1BDB4]' : 'text-[#202B25] dark:text-[#F1F4F0]'}`}>{item.name}</p>
                          <p className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">{item.quantity} · Added by {item.addedByName}</p>
                        </div>
                      </div>
                      {item.urgent && !item.purchased && <Badge variant="danger" size="sm">Urgent</Badge>}
                    </div>
                  ))}
                </div>
              </Card>

              {/* Roommates Roster — owner/manager only */}
              <Card className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-[#E3EAE4] dark:border-[#354A3D]">
                  <div className="flex items-center gap-2">
                    <Users className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                    <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">House Roommates</h2>
                  </div>
                  <Badge variant="neutral" size="sm">{members.length} Active</Badge>
                </div>
                <div className="space-y-3">
                  {members.map((m) => (
                    <div key={m.id} className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <img src={m.avatarUrl} alt={m.name} className="w-8 h-8 rounded-full object-cover border border-[#E3EAE4] dark:border-[#354A3D]" />
                        <div>
                          <p className="text-xs font-bold text-[#202B25] dark:text-[#F1F4F0]">{m.name}</p>
                          <p className="text-[10px] text-[#78847C] dark:text-[#B1BDB4]">{m.unitOrRoom}</p>
                        </div>
                      </div>
                      <Badge variant={m.role === 'WORKSPACE_MANAGER' || m.role === 'WORKSPACE_OWNER' ? 'primary' : 'neutral'} size="sm">
                        {m.role === 'WORKSPACE_OWNER' ? 'Owner' : m.role === 'WORKSPACE_MANAGER' ? 'Manager' : m.role === 'ROOMMATE' ? 'Roommate' : m.role === 'RESIDENT' ? 'Resident' : 'Member'}
                      </Badge>
                    </div>
                  ))}
                </div>
                <Button variant="outline" size="sm" className="w-full" onClick={() => navigate('/app/living/members')}>
                  Manage Roommate Profiles
                </Button>
              </Card>
            </div>
          </div>
        </>
      )}

      {/* ── ROOMMATE: Personal view ── */}
      {isRoommate && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="My Pending Chores"
              value={myTasks.filter((t) => t.status !== 'COMPLETED').length}
              subtitle="Assigned to you"
              icon={<CheckSquare className="w-5 h-5" />}
            />
            <StatCard
              title="My Outstanding Debts"
              value={`$${myDebtTotal.toFixed(2)}`}
              subtitle={`${myDebts.length} unpaid settlements`}
              icon={<Scale className="w-5 h-5" />}
            />
            <StatCard
              title="Items to Buy"
              value={pendingShopping.length}
              subtitle={`${pendingShopping.filter(s => s.urgent).length} urgent`}
              icon={<ShoppingCart className="w-5 h-5" />}
            />
            <StatCard
              title="Upcoming Bills"
              value={upcomingBills.length}
              subtitle="Household bills due"
              icon={<Bell className="w-5 h-5" />}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* My Tasks */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckSquare className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">My Assigned Chores</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/app/living/tasks')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                  All Tasks
                </Button>
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {myTasks.length === 0 ? (
                  <p className="p-4 text-sm text-[#78847C] dark:text-[#B1BDB4] text-center">No tasks assigned to you.</p>
                ) : myTasks.map((task) => (
                  <div key={task.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        onClick={() => updateTaskStatus(task.id, task.status === 'COMPLETED' ? 'TODO' : 'COMPLETED')}
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${task.status === 'COMPLETED' ? 'bg-[#234B3A] border-[#234B3A] text-white' : 'border-[#78847C]/40'}`}
                      >
                        {task.status === 'COMPLETED' && <CheckCircle2 className="w-3.5 h-3.5" />}
                      </button>
                      <div>
                        <p className={`text-sm font-semibold ${task.status === 'COMPLETED' ? 'line-through text-[#78847C]' : 'text-[#202B25] dark:text-[#F1F4F0]'}`}>{task.title}</p>
                        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Due {task.dueDate} · {task.area}</p>
                      </div>
                    </div>
                    <Badge variant={task.status === 'COMPLETED' ? 'success' : 'neutral'} size="sm">
                      {task.status === 'IN_PROGRESS' ? 'In Progress' : task.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>

            {/* My Share of Expenses */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">My Expense Share</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/app/living/expenses')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                  View All
                </Button>
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {expenses.slice(0, 4).map((exp) => {
                  const myShare = exp.splitWith.find(sw => myMember && sw.memberId === myMember.id);
                  return (
                    <div key={exp.id} className="p-4 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">{exp.title}</p>
                        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">{exp.date} · {exp.category}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">
                          ${myShare ? myShare.shareAmount.toFixed(2) : (exp.amount / Math.max(exp.splitWith.length, 1)).toFixed(2)}
                        </p>
                        {myShare && (
                          <Badge variant={myShare.settled ? 'success' : 'warning'} size="sm">
                            {myShare.settled ? 'Settled' : 'Owed'}
                          </Badge>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Shopping List */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Shared Pantry</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/app/living/shopping')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                  Full List
                </Button>
              </div>
              <div className="p-3 divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {shoppingList.slice(0, 5).map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <input type="checkbox" checked={item.purchased} onChange={() => toggleShoppingItem(item.id)} className="w-4 h-4 text-[#234B3A] rounded" />
                      <p className={`text-xs font-semibold ${item.purchased ? 'line-through text-[#78847C]' : 'text-[#202B25] dark:text-[#F1F4F0]'}`}>{item.name}</p>
                    </div>
                    {item.urgent && !item.purchased && <Badge variant="danger" size="sm">Urgent</Badge>}
                  </div>
                ))}
              </div>
            </Card>

            {/* Upcoming Bills */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Upcoming Bills</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/app/living/bills')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                  All Bills
                </Button>
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {upcomingBills.length === 0 ? (
                  <p className="p-4 text-sm text-[#78847C] dark:text-[#B1BDB4] text-center">No upcoming bills.</p>
                ) : upcomingBills.map((bill) => (
                  <div key={bill.id} className="p-4 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">{bill.title}</p>
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Due {bill.dueDate} · {bill.frequency}</p>
                    </div>
                    <p className="text-sm font-bold text-[#D9A66F]">${bill.amount.toFixed(2)}</p>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
