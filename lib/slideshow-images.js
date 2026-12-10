const mongoose = require('mongoose');

function slideIdMatches(entry, slideIdStr) {
  if (!entry) return false;
  const candidates = [entry._id, entry.id].filter((value) => value != null && value !== '');
  return candidates.some((value) => String(value) === slideIdStr);
}

function findSlideIndex(images, slideIdStr) {
  const list = images || [];
  if (String(slideIdStr).startsWith('slide-')) {
    const index = parseInt(String(slideIdStr).substring(6), 10);
    if (Number.isFinite(index) && index >= 0 && index < list.length) {
      return index;
    }
  }
  return list.findIndex((entry) => slideIdMatches(entry, slideIdStr));
}

function buildSlideshowAddImages(url) {
  return [{
    _id: new mongoose.Types.ObjectId(),
    url,
    text: '',
  }];
}

function applySlideshowEdit(images, slideIdStr, { text, url } = {}) {
  const list = (images || []).map((slide) => (slide ? { ...slide } : slide));
  const index = findSlideIndex(list, slideIdStr);
  if (index < 0) {
    return { found: false, images: list };
  }
  const next = { ...list[index], text };
  if (url) {
    next.url = url;
  }
  list[index] = next;
  return { found: true, images: list };
}

function applySlideshowDelete(images, slideIdStr) {
  const list = (images || []).map((slide) => (slide ? { ...slide } : slide));
  const id = String(slideIdStr || '');
  if (id.startsWith('slide-')) {
    const index = parseInt(id.substring(6), 10);
    if (Number.isFinite(index) && index >= 0 && index < list.length) {
      list.splice(index, 1);
      return { found: true, images: list };
    }
  }
  const next = list.filter((slide) => !slideIdMatches(slide, id));
  if (next.length === list.length) {
    return { found: false, images: list };
  }
  return { found: true, images: next };
}

module.exports = {
  buildSlideshowAddImages,
  applySlideshowEdit,
  applySlideshowDelete,
  findSlideIndex,
};
