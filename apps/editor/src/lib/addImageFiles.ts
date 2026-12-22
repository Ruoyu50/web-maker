import { addImages, type Placement } from '../store/actions';
import { useDocument } from '../store/documentStore';
import { useUi } from '../store/uiStore';
import { importImageFiles } from './images';

/**
 * Import image files into the open page. Importing takes a moment: if another page was opened
 * meanwhile, the images are not added to the wrong one.
 */
export async function addImageFiles(files: Iterable<File>, at: () => Placement | null): Promise<void> {
  const pageId = useDocument.getState().project?.id;
  const assets = await importImageFiles(files);
  if (assets.length === 0) return;
  if (useDocument.getState().project?.id !== pageId) {
    useUi.getState().set({ problem: 'The image wasn’t added, because you opened another page while it was loading.' });
    return;
  }
  addImages(assets, at() ?? undefined);
}
