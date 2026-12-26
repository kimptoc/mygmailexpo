import { decodeHtmlEntities } from './html-entities';

describe('decodeHtmlEntities', () => {
  it.each([
    ['He&#39;s', "He's"],
    ['Chris &amp; Sandra', 'Chris & Sandra'],
    ['&quot;Hi&quot;', '"Hi"'],
    ['It&#x27;s', "It's"],
    ['&#128512;', '😀'],
  ])('decodes %s', (input, expected) => {
    expect(decodeHtmlEntities(input)).toBe(expected);
  });

  it('decodes only once', () => {
    expect(decodeHtmlEntities('&amp;lt;')).toBe('&lt;');
  });

  it.each(['&unknown;', '&constructor;', '&#0;', '&#1;', '&#x7F;', '&#xD800;', '&#x110000;', 'AT&T; R&D', 'a & b'])(
    'leaves %s unchanged',
    (input) => {
      expect(decodeHtmlEntities(input)).toBe(input);
    }
  );
});
