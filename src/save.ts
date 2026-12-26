// Saving works two ways: through Claude's downloads capability when this runs as an artifact, or a plain browser download.
interface Downloads { save(r: { filename: string; data: string | Blob }): Promise<unknown> }
declare global { interface Window { claude?: { use?(name: string): Promise<Downloads | null> } } }

const host: Promise<Downloads | null> | null = window.claude?.use ? window.claude.use('downloads').catch(() => null) : null;

/** Offers the file and returns a message for the person. */
export async function saveFile(filename: string, data: string | Blob): Promise<string> {
  if (host) {
    const dl = await host;
    if (!dl) return "Saving isn't available in this view. Open the page in a browser to save.";
    try { await dl.save({ filename, data }); return `Saved ${filename}.`; }
    catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === 'declined') return 'Save cancelled.';
      if (code === 'rate_limited') return 'A save is already open. Try again in a moment.';
      if (code === 'host_unavailable') return "This app can't save files. Open the page in a browser or on a computer.";
      return "Couldn't save the file here.";
    }
  }
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: 'image/svg+xml' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return `Saved ${filename}.`;
}
