// Concurrency limiter. A worker has little memory (~150 MB): with 12 ideas, running every
// FLUX download, embedding and background catalogue job at once killed it (546
// WORKER_RESOURCE_LIMIT) and left the version stuck in `pending`.
export function limiter(max: number) {
  let active = 0;
  const queue: (() => void)[] = [];
  return async function run<T>(task: () => Promise<T>): Promise<T> {
    if (active >= max) await new Promise<void>((resolve) => queue.push(resolve));
    active++;
    try {
      return await task();
    } finally {
      active--;
      queue.shift()?.();
    }
  };
}
