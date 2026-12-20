import { useEffect } from 'react';
import type { PdfExtractedPage, PdfJob } from '../../../shared/pdf/text';
import { decodeAsset, fetchAsset } from '../../shared/media/asset-files';
import { interruptedPdfRequest, pdfDiagnostic } from '../../shared/media/pdf-diagnostics';
import { idPath, request, send } from '../../shared/lib/api';

export const wakePdfIndexer = () => window.dispatchEvent(new Event('atlas-pdf-jobs'));

/** The service checks the lease, so a closing tab cannot requeue a job already
 * paused, cancelled, completed or claimed by another tab. Only the short release
 * message should survive navigation, never PDF bytes or extracted content. */
function release(job: PdfJob) {
  return request(`/api/pdf-index/jobs/${idPath(job.id)}/control`, {
    method: 'POST',
    keepalive: true,
    body: JSON.stringify({ action: 'release', lease: job.lease }),
  }).catch(() => {
    // If the service is unreachable, the lease expires automatically.
  });
}

async function indexPdf(job: PdfJob, controller: AbortController) {
  const { signal } = controller;
  const { extractPdfPages } = await import('../../shared/media/pdf-text');
  signal.throwIfAborted();
  const asset = await fetchAsset(job.assetId, signal);
  signal.throwIfAborted();
  const pagesUrl = `/api/pdf-index/jobs/${idPath(job.id)}/pages`;
  let pageCount = job.pageCount,
    pages: PdfExtractedPage[] = [],
    batchCharacters = 0;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  const write = (batch: PdfExtractedPage[], complete = false) => {
    signal.throwIfAborted();
    return send(pagesUrl, 'POST', { lease: job.lease, pageCount, pages: batch, complete });
  };
  const flush = async () => {
    if (!pages.length) return;
    await write(pages);
    pages = [];
    batchCharacters = 0;
    window.dispatchEvent(new Event('atlas-pdf-progress'));
  };
  try {
    for await (const page of extractPdfPages(decodeAsset(asset), {
      firstPage: job.nextPage,
      signal,
      onDocument: async (count) => {
        pageCount = count;
        await write([]);
        signal.throwIfAborted();
        heartbeat = setInterval(() => {
          if (!signal.aborted) void write([]).catch(() => controller.abort());
        }, 30000);
      },
    })) {
      signal.throwIfAborted();
      pages.push(page);
      batchCharacters += page.text.length + page.items.length * 100;
      if (pages.length >= 8 || batchCharacters >= 1000000) await flush();
    }
    await flush();
    await write([], true);
  } finally {
    clearInterval(heartbeat);
  }
}

/** PDF.js works in its worker. Only the open, visible application owns a lease;
 * closed browsers and background Android views do not claim to keep working. */
export function PdfIndexRunner() {
  useEffect(() => {
    let stopped = false;
    let active: AbortController | undefined;
    let currentId: string | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const interrupted = new Set<string>();
    const run = async () => {
      if (stopped || active || document.hidden) return;
      const controller = new AbortController();
      active = controller;
      const { signal } = controller;
      let job: PdfJob | undefined;
      let releasing: Promise<unknown> | undefined;
      const relinquish = () => {
        if (job?.lease) releasing ??= release(job);
      };
      try {
        const jobs = await request<PdfJob[]>('/api/pdf-index/jobs', { signal });
        if (signal.aborted || document.hidden) return;
        const candidate = jobs.find(
          (item) =>
            item.status === 'queued' ||
            (item.status === 'running' &&
              !!item.leaseUntil &&
              item.leaseUntil < new Date().toISOString()),
        );
        if (!candidate) return;
        currentId = candidate.id;
        job = await send<PdfJob>(`/api/pdf-index/jobs/${idPath(candidate.id)}/claim`, 'POST');
        if (job.status === 'complete') return;
        // Visibility can change while the claim is in flight. Release a late
        // grant without downloading the asset or starting a second worker.
        if (signal.aborted || document.hidden) {
          relinquish();
          return;
        }
        signal.addEventListener('abort', relinquish, { once: true });
        await indexPdf(job, controller);
        interrupted.delete(job.id);
      } catch (error) {
        if (!job?.lease || signal.aborted) return;
        // A reload can cancel a fetch just before pagehide. Retry an interrupted
        // request once from the last committed page. Parsing errors never loop.
        if (interruptedPdfRequest(error) && !interrupted.has(job.id)) {
          interrupted.add(job.id);
          relinquish();
          return;
        }
        interrupted.delete(job.id);
        await send(`/api/pdf-index/jobs/${idPath(job.id)}/control`, 'POST', {
          action: 'fail',
          lease: job.lease,
          error: pdfDiagnostic(error).slice(0, 2000),
        }).catch(() => {});
      } finally {
        signal.removeEventListener('abort', relinquish);
        if (releasing) await releasing;
        currentId = undefined;
        active = undefined;
        if (!stopped) {
          window.dispatchEvent(new Event('atlas-pdf-progress'));
          timer = setTimeout(() => void run(), 5000);
        }
      }
    };
    const wake = () => {
      clearTimeout(timer);
      void run();
    };
    const suspend = () => {
      clearTimeout(timer);
      active?.abort();
    };
    const visibility = () => {
      if (document.hidden) suspend();
      else wake();
    };
    const cancel = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      interrupted.delete(id);
      if (id === currentId) active?.abort();
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) wake();
    };
    window.addEventListener('atlas-pdf-jobs', wake);
    window.addEventListener('atlas-pdf-cancel', cancel);
    window.addEventListener('pagehide', suspend);
    window.addEventListener('pageshow', restore);
    document.addEventListener('visibilitychange', visibility);
    timer = setTimeout(() => void run(), 1000);
    return () => {
      stopped = true;
      suspend();
      window.removeEventListener('atlas-pdf-jobs', wake);
      window.removeEventListener('atlas-pdf-cancel', cancel);
      window.removeEventListener('pagehide', suspend);
      window.removeEventListener('pageshow', restore);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  return null;
}
