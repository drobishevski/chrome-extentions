(() => {
  if (globalThis.__localImageReplacerInstalled) {
    return;
  }
  globalThis.__localImageReplacerInstalled = true;

  const ACTIVE_CLASS = "local-image-replacer-active";
  const TARGET_CLASS = "local-image-replacer-target";

  let active = false;
  let hoveredImage = null;

  function notifyModeChanged() {
    chrome.runtime.sendMessage({
      type: "IMAGE_REPLACER_MODE_CHANGED",
      active
    }).catch(() => {});
  }

  function setActive(nextActive) {
    active = Boolean(nextActive);
    document.documentElement.classList.toggle(ACTIVE_CLASS, active);

    if (!active && hoveredImage) {
      hoveredImage.classList.remove(TARGET_CLASS);
      hoveredImage = null;
    }

    notifyModeChanged();
    return active;
  }

  function isImageAtPoint(image, x, y) {
    if (!image.isConnected) return false;

    return Array.from(image.getClientRects()).some((rect) => (
      x >= rect.left && x <= rect.right &&
      y >= rect.top && y <= rect.bottom
    ));
  }

  function findImage(event) {
    const imageInEventPath = event.composedPath().find(
      (node) => node instanceof HTMLImageElement
    );
    if (imageInEventPath) return imageInEventPath;

    // Some sites put a transparent element over an image or set
    // `pointer-events: none` on the image itself. In both cases the <img> is
    // absent from the event path, so fall back to its rendered bounds.
    const { clientX, clientY } = event;
    const images = Array.from(document.images);
    for (let index = images.length - 1; index >= 0; index -= 1) {
      if (isImageAtPoint(images[index], clientX, clientY)) {
        return images[index];
      }
    }

    return null;
  }

  function replaceImage(image, file) {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      image.removeAttribute("srcset");
      image.removeAttribute("sizes");
      image.src = String(reader.result);
      setActive(false);
    }, { once: true });
    reader.readAsDataURL(file);
  }

  window.addEventListener("pointermove", (event) => {
    if (!active) return;
    const image = findImage(event);
    if (image === hoveredImage) return;

    hoveredImage?.classList.remove(TARGET_CLASS);
    hoveredImage = image;
    hoveredImage?.classList.add(TARGET_CLASS);
  }, true);

  window.addEventListener("pointerout", (event) => {
    if (!active || !hoveredImage) return;
    if (event.relatedTarget) return;

    hoveredImage.classList.remove(TARGET_CLASS);
    hoveredImage = null;
  }, true);

  window.addEventListener("click", (event) => {
    if (!active) return;
    const image = findImage(event);
    if (!image) return;

    event.preventDefault();
    event.stopImmediatePropagation();

    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.hidden = true;
    document.documentElement.appendChild(input);

    input.addEventListener("change", () => {
      const file = input.files?.[0];
      input.remove();
      if (file) replaceImage(image, file);
    }, { once: true });
    input.addEventListener("cancel", () => input.remove(), { once: true });
    input.click();
  }, true);

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === "IMAGE_REPLACER_GET_STATUS") {
      sendResponse({ active });
    } else if (message.type === "IMAGE_REPLACER_SET_ACTIVE") {
      sendResponse({ active: setActive(message.active) });
    }
  });
})();
