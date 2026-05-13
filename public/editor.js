/* Admin editor — live preview */

(function () {
  'use strict';

  const titleInput    = document.getElementById('title');
  const subtitleInput = document.getElementById('subtitle');
  const tagsInput     = document.getElementById('tags');
  const trixEditor    = document.querySelector('trix-editor');

  const previewTitle    = document.getElementById('preview-title');
  const previewSubtitle = document.getElementById('preview-subtitle');
  const previewTags     = document.getElementById('preview-tags');
  const previewBody     = document.getElementById('preview-body');

  let previewTimer = null;

  function updatePreview() {
    if (previewTitle && titleInput) {
      previewTitle.textContent = titleInput.value || 'Untitled';
    }
    if (previewSubtitle && subtitleInput) {
      previewSubtitle.textContent = subtitleInput.value;
      previewSubtitle.style.display = subtitleInput.value ? '' : 'none';
    }
    if (previewTags && tagsInput) {
      const tags = tagsInput.value.split(',').map(t => t.trim()).filter(Boolean);
      previewTags.innerHTML = tags.map(t => `<span>${escapeHtml(t)}</span>`).join('');
    }
    if (previewBody && trixEditor) {
      previewBody.innerHTML = trixEditor.innerHTML;
    }
  }

  function schedulePreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(updatePreview, 300);
  }

  if (titleInput)    titleInput.addEventListener('input', schedulePreview);
  if (subtitleInput) subtitleInput.addEventListener('input', schedulePreview);
  if (tagsInput)     tagsInput.addEventListener('input', schedulePreview);
  if (trixEditor)    trixEditor.addEventListener('trix-change', schedulePreview);

  updatePreview();

  const deleteForm = document.getElementById('delete-form');
  if (deleteForm) {
    deleteForm.addEventListener('submit', function (e) {
      if (!confirm('Delete this post? This cannot be undone.')) {
        e.preventDefault();
      }
    });
  }

  function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

})();
