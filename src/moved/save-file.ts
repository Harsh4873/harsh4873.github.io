const isInstalledOnPhone = (navigator as Navigator & { standalone?: boolean }).standalone === true;

async function saveFile(name: string, content: unknown): Promise<void> {
  const file = new File([JSON.stringify(content, null, 2)], name, { type: 'application/json' });
  // An iPhone icon saves files through the share sheet, under Save to Files.
  if (isInstalledOnPhone && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      // Closing the sheet is a choice. Anything else falls through to a download.
      if ((error as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  // Safari can start the download late, so both stay around for a minute.
  window.setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 60_000);
}

/** Shows the part of the page that saves a file. Call it only when there is something to save. */
export function offerFile(name: string, content: unknown): void {
  const offer = document.querySelector<HTMLElement>('#saved');
  if (!offer) return;
  offer.querySelector('button')?.addEventListener('click', () => void saveFile(name, content));
  offer.hidden = false;
}
