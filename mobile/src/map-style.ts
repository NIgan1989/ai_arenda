// The labels of the map in the person's language (the tester's note of 2026-11-29: «Pavlodar / Павлодар»,
// «Ertis River», «ÖNERKÄSIPTIK» in two lines). The OpenFreeMap style writes a place in Latin letters with its local
// name under it; here every name label becomes one line in the language of the app, else the local name.
// Labels that are not names (house numbers, road numbers) stay as they are.
const NAMED = /"name(:|_|")/;

export function nameField(lang: string): unknown[] {
  return ['coalesce', ['get', 'name:' + lang], ['get', 'name']];
}

export function localizeStyle<T extends { layers?: unknown[] }>(style: T, lang: string): T {
  if (!style || !Array.isArray(style.layers)) return style;
  const field = nameField(lang);
  return {
    ...style,
    layers: style.layers.map(layer => {
      const l = layer as { type?: string; layout?: Record<string, unknown> };
      const text = l?.layout?.['text-field'];
      if (l?.type !== 'symbol' || text == null) return layer;
      const said = typeof text === 'string' ? text : JSON.stringify(text);
      if (!NAMED.test(said) && !/\{name/.test(said)) return layer;
      return { ...l, layout: { ...l.layout, 'text-field': field } };
    }),
  };
}
