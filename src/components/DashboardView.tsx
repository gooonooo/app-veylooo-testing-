import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Eye,
  EyeOff,
  GripVertical,
  LayoutGrid,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { CrmActions } from '../hooks/useCrmData';
import { WorkspaceBillingSummary } from '../lib/billingPlans';
import {
  Activity,
  Company,
  Contact,
  DEFAULT_DASHBOARD_LAYOUT,
  DEFAULT_PIPELINE_STAGES,
  DashboardWidgetId,
  Deal,
  LIFECYCLE_STAGES,
  NavSection,
  Workspace,
} from '../types/crm';
import {
  formatCompactCurrency,
  formatCurrency,
  formatShortDate,
  isDueToday,
  isOverdue,
} from '../utils/formatters';
import { SelectedRecord } from './RecordDetailDrawer';
import { ExpiryWarningBanner } from './ExpiryWarningBanner';

interface DashboardViewProps {
  workspace: Workspace | null;
  contacts: Contact[];
  companies: Company[];
  deals: Deal[];
  activities: Activity[];
  actions: CrmActions;
  onNavigate: (section: NavSection) => void;
  onSelectRecord: (record: SelectedRecord) => void;
  onQuickCreate: (type: 'deal' | 'contact' | 'activity' | 'company') => void;
  billingSummary?: WorkspaceBillingSummary;
  isCompanyAdmin?: boolean;
  isDemoMode?: boolean;
  isAuthenticated?: boolean;
  onOpenUpgradeModal?: () => void;
}

const WIDGET_LABELS: Record<DashboardWidgetId, string> = {
  kpis: 'Revenue & Forecast KPI Strip',
  funnel: 'Pipeline Stage Funnel',
  actions: 'Next Actions Queue',
  lifecycle: 'Contact Lifecycle Funnel',
  sources: 'Revenue Attribution by Source',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  workspace,
  contacts,
  companies,
  deals,
  activities,
  actions,
  onNavigate,
  onSelectRecord,
  onQuickCreate,
  billingSummary,
  isCompanyAdmin = false,
  isDemoMode = false,
  isAuthenticated = false,
  onOpenUpgradeModal,
}) => {
  const currency = workspace?.currency || 'USD';
  const monthlyGoal = workspace?.monthlyGoal || 35000;
  const stages = workspace?.customStages || DEFAULT_PIPELINE_STAGES;
  const activeLayout = workspace?.dashboardLayout || DEFAULT_DASHBOARD_LAYOUT;

  const [hoveredStage, setHoveredStage] = useState<string | null>(null);
  const [customizeMode, setCustomizeMode] = useState(false);
  const [draggedWidget, setDraggedWidget] = useState<DashboardWidgetId | null>(null);
  const [dragOverWidget, setDragOverWidget] = useState<DashboardWidgetId | null>(null);

  const metrics = useMemo(() => {
    const openDeals = deals.filter((d) => d.status === 'Open');
    const wonDeals = deals.filter((d) => d.status === 'Won');
    const lostDeals = deals.filter((d) => d.status === 'Lost');

    const totalOpenValue = openDeals.reduce((sum, d) => sum + d.value, 0);
    const weightedForecast = openDeals.reduce(
      (sum, d) => sum + Math.round((d.value * d.probability) / 100),
      0
    );
    const wonRevenue = wonDeals.reduce((sum, d) => sum + d.value, 0);
    const closedTotal = wonDeals.length + lostDeals.length;
    const winRate = closedTotal > 0 ? Math.round((wonDeals.length / closedTotal) * 100) : 0;

    const openTasks = activities.filter((a) => a.status === 'Open');
    const overdueTasks = openTasks.filter((a) => isOverdue(a.dueDate));

    return {
      openCount: openDeals.length,
      wonCount: wonDeals.length,
      totalOpenValue,
      weightedForecast,
      wonRevenue,
      winRate,
      goalProgress: monthlyGoal > 0 ? Math.min(100, Math.round((wonRevenue / monthlyGoal) * 100)) : 0,
      openTasksCount: openTasks.length,
      overdueCount: overdueTasks.length,
    };
  }, [deals, activities, monthlyGoal]);

  const stageBreakdown = useMemo(() => {
    const activeStages = stages.filter((s) => s.kind !== 'lost');
    const maxVal = Math.max(
      1,
      ...activeStages.map((s) =>
        deals.filter((d) => d.stage === s.stage).reduce((acc, d) => acc + d.value, 0)
      )
    );
    return activeStages.map((s) => {
      const stageDeals = deals.filter((d) => d.stage === s.stage);
      const rawValue = stageDeals.reduce((sum, d) => sum + d.value, 0);
      const weighted = stageDeals.reduce(
        (sum, d) => sum + Math.round((d.value * d.probability) / 100),
        0
      );
      return {
        stage: s.stage,
        kind: s.kind,
        probability: s.defaultProbability,
        count: stageDeals.length,
        rawValue,
        weighted,
        widthPct: Math.max(6, Math.round((rawValue / maxVal) * 100)),
      };
    });
  }, [deals, stages]);

  const actionQueue = useMemo(() => {
    return activities
      .filter((a) => a.status === 'Open')
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 6);
  }, [activities]);

  const lifecycleCounts = useMemo(() => {
    const total = Math.max(1, contacts.length);
    return LIFECYCLE_STAGES.map((stage) => {
      const count = contacts.filter((c) => c.lifecycleStage === stage).length;
      return {
        stage,
        count,
        pct: Math.round((count / total) * 100),
      };
    });
  }, [contacts]);

  const sourceBreakdown = useMemo(() => {
    const map = new Map<string, { leads: number; pipeline: number }>();
    contacts.forEach((c) => {
      const cur = map.get(c.source) || { leads: 0, pipeline: 0 };
      cur.leads += 1;
      map.set(c.source, cur);
    });
    deals.forEach((d) => {
      const cur = map.get(d.source) || { leads: 0, pipeline: 0 };
      cur.pipeline += d.value;
      map.set(d.source, cur);
    });
    return Array.from(map.entries())
      .map(([source, data]) => ({ source, ...data }))
      .sort((a, b) => b.pipeline - a.pipeline || b.leads - a.leads)
      .slice(0, 5);
  }, [contacts, deals]);

  const handleWidgetDrop = async (targetId: DashboardWidgetId) => {
    setDragOverWidget(null);
    if (!draggedWidget || draggedWidget === targetId) {
      setDraggedWidget(null);
      return;
    }
    const next = [...activeLayout];
    const fromIdx = next.indexOf(draggedWidget);
    const toIdx = next.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    next.splice(fromIdx, 1);
    next.splice(toIdx, 0, draggedWidget);
    setDraggedWidget(null);
    await actions.updateDashboardLayout(next);
  };

  const toggleWidgetVisibility = async (id: DashboardWidgetId) => {
    if (activeLayout.includes(id)) {
      if (activeLayout.length <= 1) return;
      await actions.updateDashboardLayout(activeLayout.filter((w) => w !== id));
    } else {
      await actions.updateDashboardLayout([...activeLayout, id]);
    }
  };

  const renderWidget = (id: DashboardWidgetId) => {
    if (id === 'kpis') {
      return (
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 hover:border-slate-300 transition-colors rounded-xl p-5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500">Open Pipeline</span>
              <button
                type="button"
                onClick={() => onNavigate('pipeline')}
                className="text-xs text-blue-600 hover:underline inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
              >
                <span>Board</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums truncate">
              {formatCurrency(metrics.totalOpenValue, currency)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
              {metrics.openCount} active deals · {companies.length} companies
            </p>
          </div>

          <div className="bg-white border border-slate-200 hover:border-slate-300 transition-colors rounded-xl p-5 min-w-0">
            <span className="text-xs font-medium text-slate-500">Weighted Forecast</span>
            <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums truncate">
              {formatCurrency(metrics.weightedForecast, currency)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
              Stage-weighted expected revenue · {metrics.winRate}% win rate
            </p>
          </div>

          <div className="bg-white border border-slate-200 hover:border-slate-300 transition-colors rounded-xl p-5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500">Closed Won vs. Goal</span>
              <span className="text-xs font-mono tabular-nums text-emerald-700 font-medium shrink-0">
                {metrics.goalProgress}%
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums truncate">
              {formatCurrency(metrics.wonRevenue, currency)}
            </p>
            <div className="mt-2.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <svg
                className="w-full h-full block"
                viewBox="0 0 100 6"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <rect width="100" height="6" fill="#f1f5f9" />
                <rect width={metrics.goalProgress} height="6" fill="#059669" />
              </svg>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums truncate">
              Target {formatCompactCurrency(monthlyGoal, currency)} · {metrics.wonCount} won
            </p>
          </div>

          <div className="bg-white border border-slate-200 hover:border-slate-300 transition-colors rounded-xl p-5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500">Follow-up Queue</span>
              <button
                type="button"
                onClick={() => onNavigate('activities')}
                className="text-xs text-blue-600 hover:underline inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
              >
                <span>Queue</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {metrics.openTasksCount}
            </p>
            <p className="mt-1.5 text-xs tabular-nums">
              <span className={metrics.overdueCount > 0 ? 'text-red-700 font-medium' : 'text-slate-500'}>
                {metrics.overdueCount} overdue
              </span>
              <span className="text-slate-400"> · </span>
              <span className="text-slate-500">{contacts.length} total contacts</span>
            </p>
          </div>
        </section>
      );
    }

    if (id === 'funnel') {
      return (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col h-full min-w-0">
          <div className="flex items-start sm:items-center justify-between gap-4 mb-5">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 font-display">
                Pipeline Stage Funnel
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Deal volume and probability-weighted contribution across active stages
              </p>
            </div>
            <button
              type="button"
              onClick={() => onQuickCreate('deal')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Deal</span>
            </button>
          </div>

          <div className="space-y-3.5 flex-1">
            {stageBreakdown.map((row) => {
              const isHovered = hoveredStage === row.stage;
              return (
                <div
                  key={row.stage}
                  onMouseEnter={() => setHoveredStage(row.stage)}
                  onMouseLeave={() => setHoveredStage(null)}
                  onClick={() => onNavigate('pipeline')}
                  className="group cursor-pointer"
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs mb-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                      <span className="font-medium text-slate-900 group-hover:text-blue-700 truncate">
                        {row.stage}
                      </span>
                      <span className="text-slate-400 font-mono tabular-nums whitespace-nowrap">
                        {row.probability}% prob · {row.count} {row.count === 1 ? 'deal' : 'deals'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                      <span className="text-slate-500 hidden sm:inline">
                        Wtd: {formatCompactCurrency(row.weighted, currency)}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(row.rawValue, currency)}
                      </span>
                    </div>
                  </div>
                  <div className="h-7 w-full bg-slate-100 rounded-md overflow-hidden flex items-center">
                    <svg
                      className="w-full h-full block"
                      viewBox="0 0 100 28"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <rect
                        width={row.rawValue > 0 ? row.widthPct : 0}
                        height="28"
                        fill={
                          row.kind === 'won'
                            ? '#059669'
                            : isHovered
                              ? '#1d4ed8'
                              : '#2563eb'
                        }
                      />
                    </svg>
                  </div>
                </div>
              );
            })}
            {deals.length === 0 && (
              <p className="text-xs text-slate-500 pt-1">
                No deals in pipeline yet — create your first deal to populate stage totals.
              </p>
            )}
          </div>
        </div>
      );
    }

    if (id === 'actions') {
      return (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col h-full min-w-0">
          <div className="flex items-start sm:items-center justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 font-display">
                Next Actions Queue
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Prioritized calls, tasks, and meetings
              </p>
            </div>
            <button
              type="button"
              onClick={() => onQuickCreate('activity')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Task</span>
            </button>
          </div>

          {actionQueue.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <p className="text-sm font-medium text-slate-900">All caught up</p>
              <p className="text-xs text-slate-500 mt-1">
                Schedule a call or follow-up task to keep deals moving.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 flex-1">
              {actionQueue.map((act) => {
                const overdue = isOverdue(act.dueDate);
                const today = isDueToday(act.dueDate);
                return (
                  <div
                    key={act.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-medium text-slate-700">{act.type}</span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span
                          className={`font-mono tabular-nums font-medium ${
                            overdue
                              ? 'text-red-700'
                              : today
                                ? 'text-amber-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {overdue ? 'Overdue · ' : today ? 'Today · ' : ''}
                          {formatShortDate(act.dueDate)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm font-medium text-slate-900 truncate">
                        {act.subject}
                      </p>
                      {(act.contactName || act.companyName) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (act.contactId) {
                              onSelectRecord({ kind: 'contact', id: act.contactId });
                            } else if (act.companyId) {
                              onSelectRecord({ kind: 'company', id: act.companyId });
                            }
                          }}
                          className="mt-0.5 text-xs text-blue-600 hover:underline truncate max-w-full block text-left cursor-pointer"
                        >
                          {[act.contactName, act.companyName].filter(Boolean).join(' · ')}
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => actions.completeActivity(act.id, 'Completed from dashboard')}
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 rounded-md inline-flex items-center gap-1 shrink-0 self-start sm:self-auto cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Done</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    if (id === 'lifecycle') {
      return (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 h-full min-w-0">
          <div className="flex items-start sm:items-center justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 font-display">
                Contact Lifecycle Funnel
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Distribution from initial subscriber through active customer
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('contacts')}
              className="text-xs text-blue-600 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View Contacts
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {lifecycleCounts.map((item) => (
              <div
                key={item.stage}
                className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg min-w-0"
              >
                <p className="text-xs text-slate-500 truncate">{item.stage}</p>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className="text-xl font-bold text-slate-900 font-mono tabular-nums">
                    {item.count}
                  </span>
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    {item.pct}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 h-full min-w-0">
        <div className="flex items-start sm:items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 font-display">
              Revenue Attribution by Source
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Which acquisition channels drive pipeline value
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-xs text-blue-600 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Full Reports
          </button>
        </div>

        {sourceBreakdown.length === 0 ? (
          <div className="py-8 text-center border border-dashed border-slate-200 rounded-xl space-y-1.5">
            <p className="text-xs font-medium text-slate-700">No source attribution yet</p>
            <p className="text-xs text-slate-500">
              Add your first contact or deal with a lead source to measure channel revenue.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2 pr-4">Channel</th>
                  <th className="py-2 px-4 text-right">Contacts</th>
                  <th className="py-2 pl-4 text-right">Attributed Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {sourceBreakdown.map((row) => (
                  <tr key={row.source} className="h-10">
                    <td className="py-2 pr-4 font-medium text-slate-900">{row.source}</td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-600">
                      {row.leads}
                    </td>
                    <td className="py-2 pl-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatCurrency(row.pipeline, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <ExpiryWarningBanner
        workspaceId={workspace?.id}
        billingSummary={billingSummary}
        isCompanyAdmin={isCompanyAdmin}
        isDemoMode={isDemoMode}
        isAuthenticated={isAuthenticated}
        onOpenUpgradeModal={onOpenUpgradeModal}
      />
      {/* Empty Workspace Quick Start Prompt */}
      {contacts.length === 0 &&
        companies.length === 0 &&
        deals.length === 0 &&
        activities.length === 0 && (
          <div
            data-testid="dashboard-empty-state"
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-slate-900 font-display">
                Your workspace is clean and ready
              </h2>
              <p className="text-xs text-slate-600">
                Start with a contact, company, or deal below — or apply an industry blueprint in Settings.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onQuickCreate('contact')}
                className="h-9 px-3.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add First Contact</span>
              </button>
              <button
                type="button"
                onClick={() => onQuickCreate('deal')}
                className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Deal</span>
              </button>
            </div>
          </div>
        )}

      {/* Customization Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-500">
          {customizeMode
            ? 'Drag any dashboard block to reorder, or toggle widgets on/off.'
            : 'Full revenue operations dashboard · Drag & customize anytime'}
        </div>
        <div className="flex items-center gap-2">
          {customizeMode && (
            <button
              type="button"
              onClick={() => actions.updateDashboardLayout(DEFAULT_DASHBOARD_LAYOUT)}
              className="h-8 px-3 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Layout</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCustomizeMode((prev) => !prev)}
            className={`h-8 px-3 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              customizeMode
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{customizeMode ? 'Done Customizing' : 'Customize Layout'}</span>
          </button>
        </div>
      </div>

      {/* Widget Visibility Toggles in Customize Mode */}
      {customizeMode && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-700 mr-2">Visible Widgets:</span>
          {DEFAULT_DASHBOARD_LAYOUT.map((wId) => {
            const active = activeLayout.includes(wId);
            return (
              <button
                key={wId}
                type="button"
                onClick={() => toggleWidgetVisibility(wId)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : 'bg-slate-50 text-slate-500 border-slate-200 hover:text-slate-700'
                }`}
              >
                {active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{WIDGET_LABELS[wId]}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Draggable Modular Dashboard Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {activeLayout.map((widgetId) => {
          const spanClass =
            widgetId === 'kpis'
              ? 'lg:col-span-12'
              : widgetId === 'funnel'
                ? 'lg:col-span-7'
                : widgetId === 'actions'
                  ? 'lg:col-span-5'
                  : 'lg:col-span-6';
          const isDropTarget = dragOverWidget === widgetId && draggedWidget !== widgetId;

          return (
            <div
              key={widgetId}
              draggable={customizeMode}
              onDragStart={() => customizeMode && setDraggedWidget(widgetId)}
              onDragEnd={() => {
                setDraggedWidget(null);
                setDragOverWidget(null);
              }}
              onDragOver={(e) => {
                if (!customizeMode) return;
                e.preventDefault();
                if (dragOverWidget !== widgetId) setDragOverWidget(widgetId);
              }}
              onDragLeave={() => setDragOverWidget(null)}
              onDrop={() => customizeMode && handleWidgetDrop(widgetId)}
              className={`${spanClass} min-w-0 relative transition-all ${
                customizeMode ? 'rounded-xl ring-1 ring-slate-300/80' : ''
              } ${isDropTarget ? 'ring-2 ring-blue-600 bg-blue-50/30' : ''} ${
                draggedWidget === widgetId ? 'opacity-50' : ''
              }`}
            >
              {customizeMode && (
                <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900 text-white rounded-t-xl text-xs cursor-grab active:cursor-grabbing">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <GripVertical className="w-3.5 h-3.5 text-slate-400" />
                    <span>{WIDGET_LABELS[widgetId]} (Drag to reorder)</span>
                  </span>
                  {activeLayout.length > 1 && (
                    <button
                      type="button"
                      onClick={() => toggleWidgetVisibility(widgetId)}
                      className="text-slate-300 hover:text-white cursor-pointer"
                    >
                      Hide
                    </button>
                  )}
                </div>
              )}
              {renderWidget(widgetId)}
            </div>
          );
        })}
      </div>
    </div>
  );
};
