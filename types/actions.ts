export type TriggerableAction = { actionName: string; category: string; holdable: boolean }
export type ActionGroup = { category: string; items: TriggerableAction[] }
