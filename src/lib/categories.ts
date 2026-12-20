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

/** Liste d'exercices d'Alex (2026-12-20), ajoutée une fois à ses exercices et prioritaire pour deviner. */
export const CATALOG: Record<Exclude<Category, 'Cardio'>, string[]> = {
  Jambes: ['Squat barre', 'Front squat', 'Presse', 'Hack squat', 'Fentes haltères', 'Fentes bulgares', 'Leg extension', 'Leg curl allongé', 'Leg curl assis', 'Hip thrust', 'Mollets debout', 'Mollets assis', 'Goblet squat'],
  Dos: ['Tractions', 'Tirage vertical', 'Tirage horizontal poulie', 'Rowing barre', 'Rowing haltère unilatéral', 'Rowing T-bar', 'Rowing machine', 'Pull-over poulie', 'Soulevé de terre', 'Extensions lombaires'],
  Pectoraux: ['Développé couché barre', 'Développé couché haltères', 'Développé incliné barre', 'Développé incliné haltères', 'Développé décliné', 'Écarté haltères', 'Pec deck (butterfly)', 'Écarté poulie vis-à-vis', 'Pompes'],
  Épaules: ['Développé militaire', 'Développé haltères assis', 'Développé machine épaules', 'Élévations latérales', 'Élévations latérales poulie', 'Oiseau (élévations arrière)', 'Face pull', 'Shrugs'],
  Bras: ['Curl barre', 'Curl haltères', 'Curl marteau', 'Curl pupitre', 'Curl poulie', 'Dips', 'Extension triceps poulie', 'Barre au front', 'Extension triceps nuque haltère'],
  Abdos: ['Crunch', 'Crunch poulie', 'Relevé de jambes suspendu', 'Gainage', 'Russian twist'],
}

const CATALOG_BY_NAME = new Map<string, Category>(
  Object.entries(CATALOG).flatMap(([cat, names]) => names.map((n) => [norm(n), cat as Category] as const)),
)

/** Catégorie devinée d'après le nom (liste d'abord, puis mots-clés), ou null si rien ne correspond. */
export function guessCategory(name: string): Category | null {
  const n = norm(name)
  const exact = CATALOG_BY_NAME.get(n)
  if (exact) return exact
  for (const [cat, re] of RULES) if (re.test(n)) return cat
  return null
}
