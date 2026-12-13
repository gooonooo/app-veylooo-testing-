import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Activity,
  Company,
  Contact,
  CurrencyCode,
  DEFAULT_PIPELINE_STAGES,
  Deal,
  LEAD_SOURCES,
  PipelineStageConfig,
  TeamMember,
} from '../types/crm';
import { downloadCSV, formatCurrency, todayISO } from '../utils/formatters';

interface ReportsViewProps {
  deals: Deal[];
  stages?: PipelineStageConfig[];
  contacts: Contact[];
  companies: Company[];
  activities: Activity[];
  teamMembers: TeamMember[];
  currency: CurrencyCode;
}

type ReportType = 'pipeline' | 'winloss' | 'sources' | 'team';

export const ReportsView: React.FC<ReportsViewProps> = ({
  deals,
  stages = DEFAULT_PIPELINE_STAGES,
  contacts,
  activities,
  teamMembers,
  currency,
}) => {
  const [report, setReport] = useState<ReportType>('pipeline');

  const stageRows = useMemo(() => {
    return stages.map((s) => {
      const subset = deals.filter((d) => d.stage === s.stage);
      const total = subset.reduce((acc, d) => acc + d.value, 0);
      const weighted = subset.reduce(
        (acc, d) => acc + Math.round((d.value * d.probability) / 100),
        0
      );
      const avg = subset.length > 0 ? Math.round(total / subset.length) : 0;
      return {
        stage: s.stage,
        probability: s.defaultProbability,
        count: subset.length,
        total,
        weighted,
        avg,
      };
    });
  }, [deals, stages]);

  const winLossSummary = useMemo(() => {
    const won = deals.filter((d) => d.status === 'Won');
    const lost = deals.filter((d) => d.status === 'Lost');
    const open = deals.filter((d) => d.status === 'Open');
    const wonVal = won.reduce((s, d) => s + d.value, 0);
    const lostVal = lost.reduce((s, d) => s + d.value, 0);
    const closedCount = won.length + lost.length;
    const winRate = closedCount > 0 ? Math.round((won.length / closedCount) * 100) : 0;
    const avgDealSize = won.length > 0 ? Math.round(wonVal / won.length) : 0;
    return { won, lost, open, wonVal, lostVal, winRate, avgDealSize };
  }, [deals]);

  const sourceRows = useMemo(() => {
    return LEAD_SOURCES.map((src) => {
      const srcContacts = contacts.filter((c) => c.source === src);
      const srcDeals = deals.filter((d) => d.source === src);
      const wonVal = srcDeals.filter((d) => d.status === 'Won').reduce((s, d) => s + d.value, 0);
      const openVal = srcDeals.filter((d) => d.status === 'Open').reduce((s, d) => s + d.value, 0);
      const avgScore =
        srcContacts.length > 0
          ? Math.round(srcContacts.reduce((s, c) => s + c.leadScore, 0) / srcContacts.length)
          : 0;
      return {
        source: src,
        contacts: srcContacts.length,
        deals: srcDeals.length,
        openVal,
        wonVal,
        avgScore,
      };
    }).filter((r) => r.contacts > 0 || r.deals > 0);
  }, [contacts, deals]);

  const handleDownloadReport = () => {
    if (report === 'pipeline') {
      downloadCSV(
        `report-pipeline-forecast-${todayISO()}.csv`,
        ['Stage', 'Probability %', 'Deal Count', 'Total Value', 'Weighted Forecast', 'Average Deal'],
        stageRows.map((r) => [r.stage, r.probability, r.count, r.total, r.weighted, r.avg])
      );
    } else if (report === 'sources') {
      downloadCSV(
        `report-lead-sources-${todayISO()}.csv`,
        ['Source', 'Contacts', 'Avg Lead Score', 'Deals', 'Open Pipeline', 'Won Revenue'],
        sourceRows.map((r) => [r.source, r.contacts, r.avgScore, r.deals, r.openVal, r.wonVal])
      );
    } else if (report === 'winloss') {
      downloadCSV(
        `report-win-loss-${todayISO()}.csv`,
        ['Deal Title', 'Company', 'Status', 'Value', 'Source', 'Lost Reason'],
        deals
          .filter((d) => d.status !== 'Open')
          .map((d) => [d.title, d.companyName, d.status, d.value, d.source, d.lostReason])
      );
    } else {
      downloadCSV(
        `report-team-quotas-${todayISO()}.csv`,
        ['Member', 'Email', 'Role', 'Monthly Quota', 'Active'],
        teamMembers.map((m) => [m.name, m.email, m.role, m.monthlyQuota, m.active ? 'Yes' : 'No'])
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(
            [
              { id: 'pipeline', label: 'Pipeline Forecast' },
              { id: 'winloss', label: 'Win / Loss Analysis' },
              { id: 'sources', label: 'Lead Source ROI' },
              { id: 'team', label: 'Quota & Activity' },
            ] as { id: ReportType; label: string }[]
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setReport(r.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                report === r.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleDownloadReport}
          className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start lg:self-auto cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Report CSV</span>
        </button>
      </div>

      {report === 'pipeline' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900 font-display">
              Stage-by-Stage Forecast Breakdown
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Expected deal revenue weighted by stage close probability
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Stage</th>
                  <th className="py-2.5 px-4 text-right">Probability</th>
                  <th className="py-2.5 px-4 text-right">Deals</th>
                  <th className="py-2.5 px-4 text-right">Gross Value</th>
                  <th className="py-2.5 px-4 text-right">Weighted Forecast</th>
                  <th className="py-2.5 px-4 text-right">Avg. Deal Size</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {stageRows.map((row) => (
                  <tr key={row.stage} className="h-11">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{row.stage}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {row.probability}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.count}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {formatCurrency(row.total, currency)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-blue-700">
                      {formatCurrency(row.weighted, currency)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {formatCurrency(row.avg, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {report === 'winloss' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 min-w-0">
              <span className="text-xs text-slate-500">Win Rate</span>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {winLossSummary.winRate}%
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5 min-w-0">
              <span className="text-xs text-slate-500">Closed Won Revenue</span>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700 truncate">
                {formatCurrency(winLossSummary.wonVal, currency)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5 min-w-0">
              <span className="text-xs text-slate-500">Avg. Won Deal Size</span>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 truncate">
                {formatCurrency(winLossSummary.avgDealSize, currency)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5 min-w-0">
              <span className="text-xs text-slate-500">Closed Lost Value</span>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-red-700 truncate">
                {formatCurrency(winLossSummary.lostVal, currency)}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900 font-display">
                Closed Outcomes Audit Log
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Deal</th>
                    <th className="py-2.5 px-4">Account</th>
                    <th className="py-2.5 px-4">Outcome</th>
                    <th className="py-2.5 px-4 text-right">Value</th>
                    <th className="py-2.5 px-4">Notes / Loss Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {[...winLossSummary.won, ...winLossSummary.lost].map((d) => (
                    <tr key={d.id} className="h-11">
                      <td className="py-2.5 px-4 font-medium text-slate-900">{d.title}</td>
                      <td className="py-2.5 px-4 text-slate-600">{d.companyName || '—'}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={
                            d.status === 'Won'
                              ? 'text-emerald-700 font-medium'
                              : 'text-red-700 font-medium'
                          }
                        >
                          {d.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatCurrency(d.value, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">
                        {d.lostReason || d.notes || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {report === 'sources' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900 font-display">
              Lead Source &amp; Channel Performance
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Channel Source</th>
                  <th className="py-2.5 px-4 text-right">Contacts</th>
                  <th className="py-2.5 px-4 text-right">Avg. Lead Score</th>
                  <th className="py-2.5 px-4 text-right">Deals</th>
                  <th className="py-2.5 px-4 text-right">Open Pipeline</th>
                  <th className="py-2.5 px-4 text-right">Won Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {sourceRows.map((row) => (
                  <tr key={row.source} className="h-11">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{row.source}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.contacts}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.avgScore}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.deals}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {formatCurrency(row.openVal, currency)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {formatCurrency(row.wonVal, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {report === 'team' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 font-display">
                Team Quotas &amp; Activity Volume
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {activities.filter((a) => a.status === 'Completed').length} completed activities logged across workspace
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Team Member</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4 text-right">Monthly Quota</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {teamMembers.map((m) => (
                  <tr key={m.id} className="h-11">
                    <td className="py-2.5 px-4">
                      <p className="font-medium text-slate-900">{m.name}</p>
                      <p className="text-xs text-slate-500">{m.email}</p>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{m.role}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatCurrency(m.monthlyQuota, currency)}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className={m.active ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                        {m.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
