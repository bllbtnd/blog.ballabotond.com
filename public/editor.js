/* Admin editor — R2 upload, live preview, form handling */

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
      previewTags.innerHTML = tags.map(t => '<span>' + escapeHtml(t) + '</span>').join('');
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

  const coverInput    = document.getElementById('cover-file');
  const coverUrlField = document.getElementById('cover_url');
  const coverPreview  = document.getElementById('cover-preview');
  const coverLabel    = document.getElementById('cover-label');

  if (coverInput) {
    coverInput.addEventListener('change', async function () {
      const file = this.files[0];
      if (!file) return;
      coverLabel.textContent = 'Uploading…';
      try {
        const url = await uploadFile(file);
        coverUrlField.value = url;
        coverPreview.src = url;
        coverPreview.style.display = 'block';
        coverLabel.textContent = 'Change cover image';
      } catch (e) {
        coverLabel.textContent = 'Upload failed — try again';
        console.error(e);
      }
    });
  }

  document.addEventListener('trix-initialize', function () {
    const toolbar = document.querySelector('trix-toolbar');
    if (!toolbar) return;

    const fileTools = toolbar.querySelector('.trix-button-group--file-tools');
    if (fileTools) {
      const imgBtn = document.createElement('button');
      imgBtn.type = 'button';
      imgBtn.className = 'trix-button trix-button--icon';
      imgBtn.setAttribute('title', 'Insert image');
      imgBtn.setAttribute('data-trix-action', 'x-insert-image');
      imgBtn.innerHTML = '&#128247;';
      fileTools.appendChild(imgBtn);
    }

    toolbar.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-trix-action="x-insert-image"]');
      if (!btn) return;
      e.preventDefault();
      const picker = document.createElement('input');
      picker.type = 'file';
      picker.accept = 'image/jpeg,image/png,image/gif,image/webp';
      picker.addEventListener('change', async function () {
        const file = this.files[0];
        if (!file) return;
        btn.textContent = '…';
        try {
          const url = await uploadFile(file);
          const editor = document.querySelector('trix-editor').editor;
          const attachment = new Trix.Attachment({ url, contentType: file.type });
          editor.insertAttachment(attachment);
        } catch (err) {
          alert('Image upload failed: ' + err.message);
        } finally {
          btn.innerHTML = '&#128247;';
        }
      });
      picker.click();
    });
  });

  async function uploadFile(file) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch('/admin/upload', { method: 'POST', body: formData });
    if (!res.ok) throw new Error('Upload HTTP ' + res.status);
    const data = await res.json();
    if (!data.url) throw new Error('No URL in response');
    return data.url;
  }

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
