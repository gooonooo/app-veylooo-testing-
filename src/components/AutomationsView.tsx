import React, { useState } from 'react';
import { ArrowRight, Play, Plus, Trash2, Zap } from 'lucide-react';
import { CrmActions } from '../hooks/useCrmData';
import {
  AutomationActionType,
  AutomationRule,
  AutomationTrigger,
  Campaign,
  PipelineDefinition,
} from '../types/crm';

interface AutomationsViewProps {
  automations: AutomationRule[];
  pipelines: PipelineDefinition[];
  campaigns: Campaign[];
  actions: CrmActions;
}

const TRIGGER_LABELS: Record<AutomationTrigger, string> = {
  deal_stage_changed: 'Deal Stage Changes',
  lead_form_submitted: 'Inbound Lead Form Submitted',
  quote_paid: 'Invoice Marked Paid',
  contact_created: 'New Contact Created',
};

const ACTION_LABELS: Record<AutomationActionType, string> = {
  create_task: 'Create Follow-Up Task',
  send_template: 'Log & Apply Outreach Template',
  bump_lead_score: 'Boost Contact Lead Score',
  create_invoice: 'Auto-Draft Invoice',
};

export const AutomationsView: React.FC<AutomationsViewProps> = ({
  automations,
  pipelines,
  campaigns,
  actions,
}) => {
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState<AutomationTrigger>('deal_stage_changed');
  const [triggerValue, setTriggerValue] = useState('Proposal');
  const [actionType, setActionType] = useState<AutomationActionType>('create_task');
  const [actionParam, setActionParam] = useState('Follow up on proposal in 48 hours');
  const [creating, setCreating] = useState(false);
  const [testNotice, setTestNotice] = useState<string | null>(null);

  const allStageNames = Array.from(
    new Set(pipelines.flatMap((p) => p.stages.map((s) => s.stage)))
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      await actions.createAutomation({
        name: name.trim(),
        enabled: true,
        trigger,
        triggerValue: trigger === 'deal_stage_changed' ? triggerValue || 'Any' : 'Any',
        actionType,
        actionParam: actionParam.trim(),
        runCount: 0,
      });
      setName('');
    } finally {
      setCreating(false);
    }
  };

  const handleTriggerChange = (next: AutomationTrigger) => {
    setTrigger(next);
    if (next === 'deal_stage_changed') {
      setTriggerValue(allStageNames[2] || allStageNames[0] || 'Proposal');
    } else {
      setTriggerValue('Any');
    }
  };

  const handleActionTypeChange = (next: AutomationActionType) => {
    setActionType(next);
    if (next === 'create_task') setActionParam('Follow up with client within 24 hours');
    else if (next === 'bump_lead_score') setActionParam('15');
    else if (next === 'send_template') setActionParam(campaigns[0]?.name || 'Post-Demo Follow Up');
    else setActionParam('Standard Retainer Invoice');
  };

  const handleTest = async (rule: AutomationRule) => {
    await actions.runAutomationTest(rule.id);
    setTestNotice(`Executed test run for "${rule.name}". Check Tasks or Contacts to see result.`);
    setTimeout(() => setTestNotice(null), 4000);
  };

  return (
    <div className="space-y-6 w-full max-w-5xl">
      {/* Header Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900 font-display flex items-center gap-2">
            <Zap className="w-4 h-4 text-blue-600 shrink-0" />
            <span>No-Code CRM Workflow Automations</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Unlocked and active on every plan. Rules run automatically when deals move stages, forms submit, or invoices are paid.
          </p>
        </div>
        <div className="text-left sm:text-right font-mono tabular-nums shrink-0">
          <span className="text-xl font-bold text-slate-900">
            {automations.filter((a) => a.enabled).length}
          </span>
          <span className="text-xs text-slate-500 block">active rules</span>
        </div>
      </div>

      {/* Visual If -> Then Builder */}
      <form
        onSubmit={handleCreate}
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
      >
        <div>
          <h3 className="text-sm font-semibold text-slate-900 font-display">
            Build New Automation Rule (If This → Then That)
          </h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-12">
            <label className="block text-xs font-medium text-slate-700 mb-1">Rule Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Auto-schedule check-in when deal enters Negotiation"
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
            <span className="text-xs font-semibold text-slate-700 block">IF THIS HAPPENS</span>
            <select
              value={trigger}
              onChange={(e) => handleTriggerChange(e.target.value as AutomationTrigger)}
              className="w-full h-9 px-2.5 text-sm bg-white border border-slate-200 rounded-md"
            >
              {(Object.keys(TRIGGER_LABELS) as AutomationTrigger[]).map((t) => (
                <option key={t} value={t}>
                  {TRIGGER_LABELS[t]}
                </option>
              ))}
            </select>
            {trigger === 'deal_stage_changed' ? (
              <select
                value={triggerValue}
                onChange={(e) => setTriggerValue(e.target.value)}
                className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-md"
              >
                <option value="Any">Any stage change</option>
                {allStageNames.map((st) => (
                  <option key={st} value={st}>
                    Stage becomes: {st}
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-xs text-slate-500">Triggers immediately on every event</p>
            )}
          </div>

          <div className="hidden lg:flex lg:col-span-1 justify-center items-center pb-6 text-slate-400">
            <ArrowRight className="w-5 h-5" />
          </div>

          <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
            <span className="text-xs font-semibold text-blue-700 block">THEN DO THIS</span>
            <select
              value={actionType}
              onChange={(e) => handleActionTypeChange(e.target.value as AutomationActionType)}
              className="w-full h-9 px-2.5 text-sm bg-white border border-slate-200 rounded-md"
            >
              {(Object.keys(ACTION_LABELS) as AutomationActionType[]).map((a) => (
                <option key={a} value={a}>
                  {ACTION_LABELS[a]}
                </option>
              ))}
            </select>

            {actionType === 'send_template' && campaigns.length > 0 ? (
              <select
                value={actionParam}
                onChange={(e) => setActionParam(e.target.value)}
                className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-md"
              >
                {campaigns.map((c) => (
                  <option key={c.id} value={c.name}>
                    Template: {c.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={actionType === 'bump_lead_score' ? 'number' : 'text'}
                value={actionParam}
                onChange={(e) => setActionParam(e.target.value)}
                placeholder={
                  actionType === 'bump_lead_score'
                    ? 'Score points (e.g. 15)'
                    : 'Task subject or invoice title...'
                }
                className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-md"
              />
            )}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={creating || !name.trim()}
            className="h-9 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Live Rule</span>
          </button>
        </div>
      </form>

      {testNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-800">
          {testNotice}
        </div>
      )}

      {/* Existing Rules List */}
      <div className="space-y-3">
        {automations.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            No workflow rules created yet. Build your first trigger above.
          </div>
        ) : (
          automations.map((rule) => (
            <div
              key={rule.id}
              className="bg-white border border-slate-200 hover:border-slate-300 transition-colors rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-slate-900">{rule.name}</p>
                  <span
                    className={`text-xs font-medium ${
                      rule.enabled ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    · {rule.enabled ? 'Active' : 'Paused'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span className="px-2 py-0.5 bg-slate-100 rounded border border-slate-200">
                    If {TRIGGER_LABELS[rule.trigger]}
                    {rule.trigger === 'deal_stage_changed' ? ` = "${rule.triggerValue}"` : ''}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  <span className="px-2 py-0.5 bg-blue-50 text-blue-800 rounded border border-blue-200">
                    {ACTION_LABELS[rule.actionType]}
                    {rule.actionParam ? `: ${rule.actionParam}` : ''}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {rule.runCount} runs
                </span>
                <button
                  type="button"
                  onClick={() => handleTest(rule)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  <span>Test Run</span>
                </button>
                <button
                  type="button"
                  onClick={() => actions.toggleAutomation(rule.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium border rounded-lg cursor-pointer ${
                    rule.enabled
                      ? 'text-slate-700 border-slate-200 hover:bg-slate-50'
                      : 'text-emerald-700 border-emerald-200 bg-emerald-50 hover:bg-emerald-100'
                  }`}
                >
                  {rule.enabled ? 'Pause' : 'Enable'}
                </button>
                <button
                  type="button"
                  onClick={() => actions.deleteAutomation(rule.id)}
                  aria-label={`Delete ${rule.name}`}
                  className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
