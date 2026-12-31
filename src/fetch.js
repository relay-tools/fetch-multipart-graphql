import { PatchResolver } from './PatchResolver';
import { getBoundary } from './getBoundary';

export function fetchImpl(url, { onNext, onComplete, onError, ...fetchOptions }) {
    return fetch(url, fetchOptions)
        .then((response) => {
            const contentType = (!!response.headers && response.headers.get('Content-Type')) || '';
            // @defer uses multipart responses to stream patches over HTTP
            if (response.status < 300 && contentType.indexOf('multipart/mixed') >= 0) {
                const boundary = getBoundary(contentType);

                // For the majority of browsers with support for ReadableStream and TextDecoder
                const reader = response.body.getReader();
                const textDecoder = new TextDecoder();
                const patchResolver = new PatchResolver({
                    onResponse: (r) => onNext(r, { responseHeaders: response.headers, status: response.status }),
                    boundary,
                });
                return reader.read().then(function sendNext({ value, done }) {
                    let plaintext;
                    try {
                        // A UTF-8 character can span reads. Flush the decoder on the final read.
                        plaintext = textDecoder.decode(value, { stream: !done });
                        if (plaintext) {
                            patchResolver.handleChunk(plaintext);
                        }
                    } catch (err) {
                        const parseError = err;
                        parseError.response = response;
                        parseError.statusCode = response.status;
                        parseError.bodyText = plaintext;
                        onError(parseError);
                    }
                    if (done) {
                        onComplete();
                    } else {
                        reader.read().then(sendNext);
                    }
                });
            } else {
                return response.json().then((json) => {
                    onNext([json], { responseHeaders: response.headers, status: response.status });
                    onComplete();
                }, (err) => {
                    const parseError = err;
                    parseError.response = response;
                    parseError.statusCode = response.status;
                    onError(parseError);
                });
            }
        })
        .catch(onError);
}
