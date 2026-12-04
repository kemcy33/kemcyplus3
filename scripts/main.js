// Keep links usable without JavaScript; load the third-party player only on request.
document.addEventListener("click", event => {
  const link = event.target.closest("[data-video-id]");
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const id = link.dataset.videoId;
  if (!/^[\w-]{11}$/.test(id)) return;
  event.preventDefault();
  const iframe = document.createElement("iframe");
  iframe.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1";
  iframe.title = "UH UH — Official Visualizer";
  iframe.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
  iframe.allowFullscreen = true;
  iframe.referrerPolicy = "strict-origin-when-cross-origin";
  link.replaceWith(iframe);
  iframe.focus();
});
