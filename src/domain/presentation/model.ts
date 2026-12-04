import type { InstrumentKind } from '../stage'

export type BaseId =
  | 'okedo-suwaridai'
  | 'okedo-naname'
  | 'okedo-eitetsu'
  | 'okedo-tachi'
  | 'shime-suwaridai'
  | 'shime-tachidai'
  | 'nagado-suwaridai'
  | 'nagado-tachi'
  | 'nagado-naname'
export interface Person {
  readonly id: string
  readonly name: string
}
export interface StageDimensions {
  readonly width: number
  readonly depth: number
}
export interface StageView {
  readonly columns: number
  readonly rows: number
  readonly front: 'top' | 'bottom'
}
export interface Position {
  readonly x: number
  readonly y: number
}
export interface MapInstrument {
  readonly id: string
  readonly kind: InstrumentKind
  readonly customInstrumentId?: string
  readonly baseId: BaseId | null
  readonly playerIds: readonly string[]
  readonly position: Position
  readonly rotation: number
}
export interface CustomInstrument {
  readonly abbreviation?: string
  readonly id: string
  readonly name: string
  readonly kind: InstrumentKind
  readonly png?: string
}
export interface MusicMap {
  readonly id: string
  readonly title: string
  readonly stage: StageDimensions
  readonly instruments: readonly MapInstrument[]
  readonly kumis?: readonly Kumi[]
}
export interface Kumi {
  readonly id: string
  readonly name: string
  readonly instrumentIds: readonly string[]
  readonly playerIds: readonly string[]
}
export interface TextTransition {
  readonly id: string
  readonly tsunagiName: string
  readonly instructions: string
  readonly instructionsFormat?: 'html'
  readonly participantIds: readonly string[]
  readonly needsReview: boolean
}
export interface ManualMaterial {
  readonly id: string
  readonly name: string
  readonly quantity: number
}
export type SequenceItem =
  | { readonly kind: 'map'; readonly id: string }
  | { readonly kind: 'transition'; readonly id: string }
export interface IssueLink {
  readonly id: string
  /** Keeps the context readable if the linked entity is removed. */
  readonly label: string
}
export type IssueAction = 'created' | 'edited' | 'resolved' | 'reopened'
export interface PresentationIssue {
  readonly id: string
  readonly title: string
  readonly details: string
  readonly map: IssueLink | null
  readonly person: IssueLink | null
  readonly resolved: boolean
  readonly history: readonly {
    readonly action: IssueAction
    readonly at: string
  }[]
}
export interface Presentation {
  readonly stageView?: StageView
  readonly id: string
  readonly title: string
  readonly people: readonly Person[]
  /** Legacy v1 field; the current editor includes every person in the presentation list. */
  readonly rosterIds: readonly string[]
  readonly maps: readonly MusicMap[]
  readonly transitions: readonly TextTransition[]
  readonly sequence: readonly SequenceItem[]
  readonly materials: readonly ManualMaterial[]
  readonly customInstruments?: readonly CustomInstrument[]
  readonly issues?: readonly PresentationIssue[]
  readonly includeIssuesInPdf?: boolean
}
