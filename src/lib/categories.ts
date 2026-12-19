import type { Category } from '../data/types'

/** Nom ramené en minuscules sans accents ni ponctuation : « Pull-over » → « pull over » */
const norm = (name: string) =>
  ' ' + name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' '

/**
 * Règles par mots-clés, dans l'ordre : la première qui correspond gagne.
 * L'ordre règle les ambiguïtés : « leg curl » (Jambes) avant « curl » (Bras),
 * « rowing menton » (Épaules) avant « rowing » (Dos), « développé militaire » avant « développé ».
 */
const RULES: [Category, RegExp][] = [
  ['Cardio', / (tapis|velo|rameur|elliptique|course|stepper|corde a sauter|assault|airbike|air bike|ski ?erg|spinning|cardio|marche) /],
  ['Abdos', / (crunch|gainage|planche|abdos?|abdominaux|releves? de (jambes|genoux)|russian twist|roue|ab wheel|obliques?|sit ?ups?|hollow|mountain climbers?|leg raises?|v ups?) /],
  ['Épaules', / (rowing menton|tirage menton|upright|oiseau|face ?pull|shrugs?|haussements?|elevations? (laterales?|frontales?|arriere)|laterales?|frontales?|militaire|developpe (halteres )?assis|arnold|epaules?|deltoides?|overhead|ohp|pec deck inverse|reverse (fly|pec deck)|ecartes? arriere) /],
  ['Jambes', / (leg curl|nordic|leg ext(ension)?s?|squats?|presse|leg press|fentes?|lunges?|hip thrusts?|fessiers?|glutes?|pont|abduct(eurs?|ion)|adduct(eurs?|ion)|roumain|rdl|mollets?|calf|calves|ischios?|ischio jambiers|quadri(ceps)?|step ups?|good mornings?|hack|cuisses?|jambes?|sissy) /],
  ['Bras', / (triceps|biceps|curls?|dips|barre au front|skull ?crushers?|marteau|hammer curl|pushdowns?|avant bras|poignets?|kickbacks? triceps) /],
  ['Jambes', / (kickbacks?) /],
  ['Dos', / (tractions?|tirage|rowing|rows?|pull ?over|pullover|lat|lats|souleve de terre|deadlift|lombaires?|dos|pull ?ups?|chin ?ups?|t ?bar|dorsaux|trapezes?) /],
  ['Pectoraux', / (developpe (couche|incline|decline)|couche|bench|ecartes?|pecs?|pectoraux|butterfly|pompes?|push ?ups?|chest|vis a vis) /],
]

/** Catégorie devinée d'après le nom, ou null si rien ne correspond. */
export function guessCategory(name: string): Category | null {
  const n = norm(name)
  for (const [cat, re] of RULES) if (re.test(n)) return cat
  return null
}
