export interface MineableElement {
  name: string
  rarity?: string
  density?: number
  instability?: number
  resistance?: number
  fpsScanSignature?: number
  scanSignature?: number
  groundScanSignature?: number
}

export interface MiningData {
  version: string
  mineableElements: Record<string, MineableElement>
}
