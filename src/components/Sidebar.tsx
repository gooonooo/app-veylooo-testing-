import React from 'react';
import {
  BarChart2,
  Building2,
  CalendarClock,
  CheckSquare,
  CreditCard,
  Download,
  FileText,
  FolderOpen,
  HelpCircle,
  Kanban,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Sliders,
  Sun,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { InterfaceMode, NavSection, Workspace } from '../types/crm';
import { getInitials } from '../utils/formatters';

interface SidebarProps {
  activeSection: NavSection;
  interfaceMode: InterfaceMode;
  onSelectSection: (section: NavSection) => void;
  workspace: Workspace | null;
  counts: {
    openDeals: number;
    contacts: number;
    companies: number;
    openTasks: number;
    openQuotes?: number;
    filesCount?: number;
  };
  isAuthenticated: boolean;
  isDemoMode?: boolean;
  isPlanActive?: boolean;
  needsEmailVerification?: boolean;
  userEmail: string;
  userName: string;
  onOpenAuth: (mode?: 'login' | 'signup' | 'reset') => void;
  onSignOut: () => Promise<void>;
  onExportBackup: () => void;
  onReplayWalkthrough?: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const COMPLETE_NAV_GROUPS: {
  label: string;
  items: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[];
}[] = [
  {
    label: 'Overview',
    items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Sales CRM',
    items: [
      { id: 'pipeline', label: 'Pipeline', icon: Kanban },
      { id: 'contacts', label: 'Contacts', icon: Users },
      { id: 'companies', label: 'Companies', icon: Building2 },
      { id: 'quotes', label: 'Quotes & Invoices', icon: FileText },
      { id: 'activities', label: 'Activities', icon: CheckSquare },
      { id: 'files', label: 'Files', icon: FolderOpen },
    ],
  },
  {
    label: 'Growth & Automation',
    items: [
      { id: 'campaigns', label: 'Outreach & Forms', icon: Mail },
      { id: 'scheduler', label: 'Meeting Scheduler', icon: CalendarClock },
      { id: 'automations', label: 'Automations', icon: Zap },
      { id: 'reports', label: 'Reports', icon: BarChart2 },
    ],
  },
  {
    label: 'Account & Workspace',
    items: [
      { id: 'billing', label: 'Pricing & Billing', icon: CreditCard },
      { id: 'settings', label: 'Settings', icon: Sliders },
    ],
  },
];

const SIMPLE_NAV_GROUPS: {
  label: string;
  items: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[];
}[] = [
  {
    label: 'Daily CRM',
    items: [
      { id: 'dashboard', label: 'Today', icon: Sun },
      { id: 'pipeline', label: 'Deals', icon: Kanban },
      { id: 'contacts', label: 'Contacts', icon: Users },
      { id: 'quotes', label: 'Quotes & Bills', icon: FileText },
      { id: 'activities', label: 'Tasks', icon: CheckSquare },
    ],
  },
  {
    label: 'Account & Workspace',
    items: [
      { id: 'billing', label: 'Pricing & Billing', icon: CreditCard },
      { id: 'settings', label: 'Settings', icon: Sliders },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  interfaceMode,
  onSelectSection,
  workspace,
  counts,
  isAuthenticated,
  isDemoMode = false,
  isPlanActive = true,
  needsEmailVerification = false,
  userEmail,
  userName,
  onOpenAuth,
  onSignOut,
  onExportBackup,
  onReplayWalkthrough,
  mobileOpen,
  onCloseMobile,
}) => {
  const getCount = (id: NavSection): number | null => {
    if (id === 'pipeline') return counts.openDeals;
    if (id === 'contacts') return counts.contacts;
    if (id === 'companies') return counts.companies;
    if (id === 'quotes') return counts.openQuotes ?? null;
    if (id === 'activities') return counts.openTasks;
    if (id === 'files') return counts.filesCount ?? null;
    return null;
  };

  const navGroups = interfaceMode === 'simple' ? SIMPLE_NAV_GROUPS : COMPLETE_NAV_GROUPS;

  const navContent = (
    <div className="h-full w-60 bg-slate-900 text-slate-100 flex flex-col border-r border-slate-800">
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-800 shrink-0">
        <span className="text-base font-bold tracking-tight text-white font-display whitespace-nowrap shrink-0">
          Kestrel CRM
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-md"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-4 py-3 border-b border-slate-800">
        <p className="text-xs text-slate-400 truncate">
          {workspace?.name || 'Business Workspace'}
        </p>
        <p className="text-xs text-slate-500 truncate mt-0.5">
          {interfaceMode === 'simple' ? 'Simple Mode · Daily Flow' : workspace?.industry || 'Complete Suite'}
        </p>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            <p className="px-2.5 mb-1.5 text-xs font-medium text-slate-400">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                const count = getCount(item.id);
                const isLockedItem =
                  isAuthenticated &&
                  !isDemoMode &&
                  !isPlanActive &&
                  item.id !== 'billing' &&
                  item.id !== 'settings';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectSection(isLockedItem ? 'billing' : item.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : isLockedItem
                          ? 'text-slate-500 hover:bg-slate-800/70 hover:text-slate-300'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="whitespace-nowrap truncate">{item.label}</span>
                    </span>
                    {isLockedItem ? (
                      <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    ) : (
                      count !== null && (
                        <span
                          className={`text-xs font-mono tabular-nums shrink-0 ${
                            isActive ? 'text-blue-100' : 'text-slate-400'
                          }`}
                        >
                          {count}
                        </span>
                      )
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5 px-2 py-1.5">
          <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-semibold text-slate-200 shrink-0">
            {getInitials(userName)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-slate-100 truncate">{userName}</p>
            <p className="text-xs text-slate-400 truncate">
              {isAuthenticated ? userEmail : 'Local workspace'}
            </p>
          </div>
        </div>
        {onReplayWalkthrough && (isDemoMode || !isAuthenticated || isPlanActive) && (
          <button
            type="button"
            data-testid="sidebar-quick-tour"
            onClick={() => {
              onReplayWalkthrough();
              onCloseMobile();
            }}
            className="mt-2 w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5 text-blue-400" />
            <span>Quick Tour &amp; Setup</span>
          </button>
        )}
        {(isDemoMode || !isAuthenticated || isPlanActive) && (
          <button
            type="button"
            onClick={() => {
              onExportBackup();
              onCloseMobile();
            }}
            className="mt-1 w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Download full CRM database (deals, contacts, companies, activities) as JSON"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Backup Database (.json)</span>
          </button>
        )}

        {isAuthenticated ? (
          <>
            {needsEmailVerification && (
              <button
                type="button"
                onClick={() => {
                  onOpenAuth('login');
                  onCloseMobile();
                }}
                className="mt-1 w-full flex items-center justify-center gap-2 px-2.5 py-1.5 text-xs font-medium text-amber-200 bg-amber-900/50 hover:bg-amber-900/70 border border-amber-700/60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Verify Email for Cloud Sync</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="mt-1 w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </>
        ) : (
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                onOpenAuth('login');
                onCloseMobile();
              }}
              className="flex items-center justify-center px-2.5 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenAuth('signup');
                onCloseMobile();
              }}
              className="flex items-center justify-center px-2.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Sign Up</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0 self-start">
        {navContent}
      </aside>

      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Navigation sidebar"
          className="fixed inset-0 z-50 lg:hidden flex"
        >
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full max-w-[85vw] sm:max-w-xs shadow-2xl flex flex-col">
            {navContent}
          </div>
        </div>
      )}
    </>
  );
};
