import type { GmailMessagePart } from '@/types/gmail';
import { formatFileSize, getAttachments } from './attachments';

const file = (filename: string, size: number, contentId?: string): GmailMessagePart => ({
  partId: '1',
  mimeType: 'application/octet-stream',
  filename,
  headers: contentId ? [{ name: 'Content-Id', value: `<${contentId}>` }] : [],
  body: { size },
});
const text: GmailMessagePart = { partId: '0', mimeType: 'text/plain', filename: '', body: { size: 5 } };
const names = (parts: GmailMessagePart[], html?: string) =>
  getAttachments({ mimeType: 'multipart/mixed', parts }, html).map(a => a.filename);

describe('getAttachments', () => {
  it('returns nothing for an email without files', () => {
    expect(names([text])).toEqual([]);
    expect(getAttachments({ headers: [] })).toEqual([]);
  });

  it('lists names and sizes, including files in nested parts', () => {
    const nested = { partId: '2', mimeType: 'multipart/related', filename: '', parts: [file('b.png', 20)] };
    expect(getAttachments({ parts: [text, file('a.pdf', 10), nested] })).toEqual([
      { filename: 'a.pdf', size: 10 },
      { filename: 'b.png', size: 20 },
    ]);
  });

  it('lists a file that is the whole message', () => {
    expect(getAttachments({ ...file('scan.pdf', 30) })).toEqual([{ filename: 'scan.pdf', size: 30 }]);
  });

  it('leaves out only the pictures embedded in the body', () => {
    const parts = [file('logo.png', 1, 'img1'), file('photo.jpg', 2, 'img10'), file('doc.pdf', 3)];
    expect(names(parts, '<img src="cid:img1">')).toEqual(['photo.jpg', 'doc.pdf']);
    expect(names(parts)).toEqual(['logo.png', 'photo.jpg', 'doc.pdf']);
  });

  it.each(['<img src="cid:a%40b.c">', "<img src='CID:a@b.c'>", '<td style="background:url(cid:a@b.c)">'])(
    'recognises the embedded picture in %s',
    html => expect(names([file('logo.png', 1, 'a@b.c')], html)).toEqual([])
  );

  it('copes with a stray percent sign in a content id', () => {
    expect(names([file('logo.png', 1, '100%')], '<img src="cid:100%">')).toEqual([]);
  });

  it('lists an attached email without its own attachments', () => {
    const inner = [file('inner.pdf', 5)];
    const email = { ...file('forwarded.eml', 50), mimeType: 'message/rfc822', parts: inner };
    expect(names([text, email])).toEqual(['forwarded.eml']);
    expect(names([text, { ...email, filename: '' }])).toEqual([]);
  });
});

describe('formatFileSize', () => {
  it.each([
    [0, '0 B'],
    [1023, '1023 B'],
    [1024, '1 KB'],
    [250000, '244 KB'],
    [1048575, '1 MB'],
    [2516582, '2.4 MB'],
    [25 * 1024 * 1024, '25 MB'],
  ])('formats %d bytes as %s', (bytes, expected) => {
    expect(formatFileSize(bytes)).toBe(expected);
  });
});
