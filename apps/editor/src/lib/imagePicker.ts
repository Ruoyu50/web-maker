import { addImages } from '../store/actions';
import { importImageFiles } from './images';

/** Open the OS file picker for images and add them to the current section. */
export function openImagePicker(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.multiple = true;
  input.onchange = async () => {
    if (input.files?.length) addImages(await importImageFiles(input.files));
  };
  input.click();
}
