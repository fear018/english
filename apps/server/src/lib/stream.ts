/** Yields text in word-sized chunks (used when a reply was buffered before showing it). */
export async function* chunked(text: string): AsyncIterable<string> {
  for (const chunk of text.match(/\S+\s*|\s+/g) ?? []) {
    await Promise.resolve();
    yield chunk;
  }
}

/** Concatenates async text streams. */
export async function* concatStreams(
  ...parts: (AsyncIterable<string> | string | (() => AsyncIterable<string>))[]
): AsyncIterable<string> {
  for (const part of parts) {
    if (typeof part === 'string') {
      if (part) yield part;
    } else if (typeof part === 'function') {
      yield* part();
    } else {
      yield* part;
    }
  }
}

export async function collect(stream: AsyncIterable<string>): Promise<string> {
  let text = '';
  for await (const chunk of stream) text += chunk;
  return text;
}
