import type { Component } from 'vue'
import ActionsTab from '../components/tabs/ActionsTab.vue'
import HybridTab from '../components/tabs/HybridTab.vue'
import MiningTab from '../components/tabs/MiningTab.vue'
import OptionsTab from '../components/tabs/OptionsTab.vue'
import TelemetryTab from '../components/tabs/TelemetryTab.vue'
import TestTab from '../components/tabs/TestTab.vue'

export interface TabDefinition {
  id: string
  icon: string
  label: string
  title?: string
  component: Component
  /** Placed below the main menu, without the "Edit" button */
  secondary?: boolean
  workspaceClass?: string
}

/** To add a tab: create its component, then add a line here (English label goes in i18n/en.ts). */
export const tabs: TabDefinition[] = [
  {
    id: 'telemetry',
    icon: '▫',
    label: 'Télém.',
    title: 'Télémétrie',
    component: TelemetryTab,
    workspaceClass: 'telemetry-workspace',
  },
  { id: 'actions', icon: '⌘', label: 'Actions', component: ActionsTab, workspaceClass: 'actions-workspace' },
  { id: 'hybrid', icon: '⚡', label: 'Hybride', component: HybridTab },
  { id: 'mining', icon: '⛏', label: 'Minage', component: MiningTab },
  { id: 'test', icon: '🧪', label: 'Test', component: TestTab },
  { id: 'options', icon: '⚙', label: 'Options', component: OptionsTab, secondary: true },
]
