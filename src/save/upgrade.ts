import { ALL_LOOKS } from '../sim/album'
import { CONFIG } from '../sim/config'
import { freeDogNames } from '../sim/dog'
import { freshGoals } from '../sim/goals'

/** Turns a save from an earlier stage into one for this version. Anything else comes back unchanged, for the loader to judge. */
export function upgradeSave(raw: unknown): unknown {
  return fromVersion9(fromVersion8(fromStage7(fromStage6(fromStage5(fromStage4(fromStage3(fromStage2(fromStage1(raw)))))))))
}
function fromStage2(raw: unknown): unknown {
  const s = raw as any
  return s?.version === 2 ? { ...s, version: 3, playerName: '', quiz: { lastPaidDay: null, right: [], wrong: [] } } : raw
}
function fromStage3(raw: unknown): unknown {
  const s = raw as any
  if (s?.version !== 3 || !Array.isArray(s.cages)) return raw
  return {
    ...s,
    version: 4,
    cages: s.cages.map((c: any) => ({ ...c, items: [], birds: Array.isArray(c?.birds) ? c.birds.map((b: any) => ({ ...b, sickDays: null })) : c?.birds })),
  }
}
function fromStage1(raw: unknown): unknown {
  const s = raw as any
  if (s?.version !== 1 || !Array.isArray(s.cages)) return raw
  return {
    ...s,
    version: 2,
    // Taken from the game itself, so opening the same save again changes nothing.
    seed: Math.floor((Number(s.day) || 0) * 1e6 + (Number(s.coins) || 0)) >>> 0,
    nextId: 3,
    birdsRaised: 0,
    lastMateGiftDay: null,
    cages: s.cages.map((c: any) => ({
      ...c,
      eggs: [],
      laying: 0,
      birds: Array.isArray(c?.birds) ? c.birds.map((b: any) => ({ ...b, place: 'parent', gifted: false, grown: true })) : c?.birds,
    })),
  }
}
/** The one dog there was had no name, and nothing said what it was. It becomes the father of a family to come. */
function fromVersion9(raw: unknown): unknown {
  const s = raw as any
  if (s?.version !== 9 || !Array.isArray(s.cages)) return raw
  const { dog, ...rest } = s
  if (!dog) return { ...rest, version: 10, dogs: [], pup: 0 }
  const birds = s.cages.flatMap((c: any) => (Array.isArray(c?.birds) ? c.birds : []))
  const [name] = freeDogNames('male', birds.map((b: any) => String(b?.name)))
  return { ...rest, version: 10, nextId: s.nextId + 1, dogs: [{ id: `dog-${s.nextId}`, name, sex: 'male', born: false, ageDays: CONFIG.dog.growDays, food: dog.food, kept: false }], pup: 0 }
}
/** The colors that live here are in the album from the start. They are not paid for: that is for finding new ones. */
function fromVersion8(raw: unknown): unknown {
  const s = raw as any
  if (s?.version !== 8 || !Array.isArray(s.cages)) return raw
  const birdsOf = (c: any): any[] => (Array.isArray(c?.birds) ? c.birds : [])
  const looks = s.cages.flatMap((c: any) => birdsOf(c).filter((b) => b?.grown === true).map((b) => b.look))
  return {
    ...s,
    version: 9,
    gift: { last: null, next: 0 },
    goals: freshGoals(),
    album: [...new Set(looks)].filter((look) => ALL_LOOKS.includes(look as string)),
    cages: s.cages.map((c: any) => ({ ...c, birds: Array.isArray(c?.birds) ? c.birds.map((b: any) => ({ ...b, petting: { day: 0, times: 0 } })) : c?.birds })),
  }
}
function fromStage7(raw: unknown): unknown {
  const s = raw as any
  if (s?.version !== 7 || !Array.isArray(s.cages)) return raw
  return { ...s, version: 8, cages: s.cages.map((c: any) => ({ ...c, basket: 0, birds: Array.isArray(c?.birds) ? c.birds.map((b: any) => ({ ...b, kept: false })) : c?.birds })) }
}
/** Whoever has a game already knows how to play. */
function fromStage6(raw: unknown): unknown {
  const s = raw as any
  return s?.version === 6 ? { ...s, version: 7, guide: null } : raw
}
function fromStage5(raw: unknown): unknown {
  const s = raw as any
  if (s?.version !== 5) return raw
  const visit = s.fox?.visit
  // There was only one cage for the fox to be at.
  return { ...s, version: 6, fox: visit ? { ...s.fox, visit: { cageId: 'cage-1', ...visit } } : s.fox, incubator: null, raised: [] }
}
function fromStage4(raw: unknown): unknown {
  const s = raw as any
  if (s?.version !== 4 || !s.stock || typeof s.stock !== 'object') return raw
  // Taken from the game itself, so opening the same save again changes nothing.
  const luck = ((Number(s.seed) || 0) % 1000) / 1000
  const [least, most] = CONFIG.fox.everyDays
  return {
    ...s,
    version: 5,
    stock: { ...s.stock, bones: 0 },
    fox: { comesOn: Math.max(CONFIG.fox.firstDays, (Number(s.day) || 0) + least + luck * (most - least)), visit: null },
    dog: null,
    bowl: 0,
  }
}
