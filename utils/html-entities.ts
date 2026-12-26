const NAMED_ENTITIES = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
  ['nbsp', '\u00a0'],
]);

const MAX_CODE_POINT = 0x10ffff;

function isDecodable(codePoint: number): boolean {
  const isControl = codePoint < 0x20 && ![0x09, 0x0a, 0x0d].includes(codePoint);
  const isDeleteOrC1 = codePoint >= 0x7f && codePoint <= 0x9f;
  const isSurrogate = codePoint >= 0xd800 && codePoint <= 0xdfff;
  return codePoint <= MAX_CODE_POINT && !isControl && !isDeleteOrC1 && !isSurrogate;
}

// Decodes in a single pass so already-escaped text is only unescaped once:
// `&amp;lt;` becomes `&lt;`, not `<`. Unknown entities are left as they are.
export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (entity, hex, decimal, name) => {
    if (name) return NAMED_ENTITIES.get(name.toLowerCase()) ?? entity;
    const codePoint = hex ? parseInt(hex, 16) : parseInt(decimal, 10);
    return isDecodable(codePoint) ? String.fromCodePoint(codePoint) : entity;
  });
}
