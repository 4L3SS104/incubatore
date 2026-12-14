import { describe, expect, it, vi } from 'vitest';
import type { FeedPage, ProjectCard } from '@/api/projects';
import { useFeed } from './feed';

const card = (id: string) => ({ id }) as ProjectCard;
const page = (ids: string[], nextCursor: string | null): FeedPage => ({ items: ids.map(card), nextCursor });

describe('useFeed · scroll infinito', () => {
  it('carica le pagine in ordine passando il cursore, poi si ferma', async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce(page(['a', 'b'], 'c1'))
      .mockResolvedValueOnce(page(['c'], null));
    const feed = useFeed(fetchPage);

    await feed.loadMore();
    await feed.loadMore();
    await feed.loadMore(); // finito: nessuna richiesta in più

    expect(fetchPage.mock.calls).toEqual([[null], ['c1']]);
    expect(feed.items.value.map((p) => p.id)).toEqual(['a', 'b', 'c']);
    expect(feed.done.value).toBe(true);
    expect(feed.lastLoaded.value).toBe(1);
  });

  it('una sola richiesta alla volta', async () => {
    let resolve!: (p: FeedPage) => void;
    const fetchPage = vi.fn().mockReturnValue(new Promise<FeedPage>((r) => (resolve = r)));
    const feed = useFeed(fetchPage);

    const first = feed.loadMore();
    void feed.loadMore();
    resolve(page(['a'], null));
    await first;

    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it('errore: segna failed e si può riprovare con lo stesso cursore', async () => {
    const fetchPage = vi.fn().mockRejectedValueOnce(new Error('rete')).mockResolvedValueOnce(page(['a'], null));
    const feed = useFeed(fetchPage);

    await feed.loadMore();
    expect(feed.failed.value).toBe(true);
    await feed.loadMore();

    expect(fetchPage.mock.calls).toEqual([[null], [null]]);
    expect(feed.items.value).toHaveLength(1);
    expect(feed.failed.value).toBe(false);
  });

  it('niente doppioni', async () => {
    const fetchPage = vi.fn().mockResolvedValueOnce(page(['a', 'b'], 'c1')).mockResolvedValueOnce(page(['b', 'c'], null));
    const feed = useFeed(fetchPage);
    await feed.loadMore();
    await feed.loadMore();
    expect(feed.items.value.map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });
});
