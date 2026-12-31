import { TextEncoder, TextDecoder } from 'util';
import { fetchImpl } from '../fetch';

global.TextDecoder = TextDecoder;

test('preserves UTF-8 characters split across multipart chunks', async () => {
    const originalFetch = global.fetch;
    const data = { city: 'São Paulo', symbol: '🌎' };
    const body = [
        '',
        '---',
        'Content-Type: application/json',
        '',
        JSON.stringify({ data }),
        '-----',
        '',
    ].join('\r\n');
    const bytes = new TextEncoder().encode(body);
    const chunks = Array.from(bytes, (byte) => Uint8Array.of(byte));
    const read = async () =>
        chunks.length ? { value: chunks.shift(), done: false } : { done: true };

    global.fetch = async () => ({
        status: 200,
        headers: { get: () => 'multipart/mixed; boundary="-"' },
        body: { getReader: () => ({ read }) },
    });

    const received = [];
    try {
        await new Promise((resolve, reject) => {
            fetchImpl('/graphql', {
                onNext: (parts) => received.push(...parts),
                onComplete: resolve,
                onError: reject,
            });
        });
        expect(received).toEqual([{ data }]);
    } finally {
        global.fetch = originalFetch;
    }
});
