import type { Question, Topic } from '../sim/quiz'
import facts from './facts.json'
import questions from './questions.json'

export interface Fact {
  topic: Topic
  title: string
  text: string
  source: string
  /** Only true of birds that look like this. Without it, it is true of the whole species group. */
  looks?: string[]
}
export interface TopicInfo {
  id: Topic
  name: string
  picture: string
}
export const TOPICS: TopicInfo[] = [
  { id: 'general', name: 'All birds', picture: 'book/general.webp' },
  { id: 'lovebird', name: 'Lovebirds', picture: 'book/lovebird.webp' },
  { id: 'budgie', name: 'Budgies', picture: 'book/budgie.webp' },
  { id: 'cockatiel', name: 'Cockatiels', picture: 'book/cockatiel.webp' },
  { id: 'conure', name: 'Conures', picture: 'book/conure.webp' },
  { id: 'africanGrey', name: 'African greys', picture: 'book/africanGrey.webp' },
  { id: 'macaw', name: 'Macaws', picture: 'book/macaw.webp' },
]
/** Checked against the page each one names. See `book.test.ts` for the rules they follow. */
export const FACTS = facts as Fact[]
export const QUESTIONS = questions as unknown as Question[]
