(() => {
  const form = document.getElementById('profileForm');
  const message = document.getElementById('profileMsg');
  const avatarInput = document.getElementById('avatar');
  const preview = document.getElementById('avatarPreview');
  if (!form || !message || !avatarInput || !preview) return;

  const fallbackAvatar = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 80 80%22%3E%3Ccircle cx=%2240%22 cy=%2240%22 r=%2240%22 fill=%22%23212638%22/%3E%3Ctext x=%2240%22 y=%2252%22 font-size=%2234%22 text-anchor=%22middle%22 fill=%22%23aaa0ff%22%3E?%3C/text%3E%3C/svg%3E';
  let avatarUrl = '';
  let previewObjectUrl = '';
  const submitButton = form.querySelector('[type="submit"]');

  function setMessage(text, state = '') {
    message.textContent = text;
    message.dataset.state = state;
    message.setAttribute('role', state === 'error' ? 'alert' : 'status');
  }

  window.me.then((user) => {
    if (!user) {
      const next = encodeURIComponent('/profile');
      location.href = `/login?next=${next}`;
      return;
    }
    form.elements.display_name.value = user.display_name || user.username || '';
    avatarUrl = user.avatar_url || '';
    preview.src = avatarUrl || fallbackAvatar;
  }).catch(() => {
    setMessage('Could not load your profile. Please refresh and try again.', 'error');
  });

  avatarInput.addEventListener('change', () => {
    const file = avatarInput.files && avatarInput.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      avatarInput.value = '';
      setMessage('Please choose an image file.', 'error');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      avatarInput.value = '';
      setMessage('Image must be 4 MB or smaller.', 'error');
      return;
    }
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = URL.createObjectURL(file);
    preview.src = previewObjectUrl;
    setMessage('Image preview ready. Save to apply the changes.');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const name = form.elements.display_name.value.trim();
    if (name.length < 2 || name.length > 60) {
      setMessage('Display name must be between 2 and 60 characters.', 'error');
      return;
    }

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.setAttribute('aria-busy', 'true');
      submitButton.dataset.originalText ||= submitButton.textContent;
      submitButton.textContent = 'Saving…';
    }
    setMessage('Saving your profile…');

    try {
      const file = avatarInput.files && avatarInput.files[0];
      if (file) {
        const upload = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          body: file
        });
        const uploadData = await upload.json().catch(() => ({}));
        if (!upload.ok || !uploadData.url) {
          throw new Error(uploadData.error || 'Could not upload the profile image.');
        }
        avatarUrl = uploadData.url;
      }

      await window.api('/api/profile', {
        json: { display_name: name, avatar_url: avatarUrl }
      });
      setMessage('Your profile has been updated successfully.', 'success');
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = '';
      }
      avatarInput.value = '';
      if (avatarUrl) preview.src = avatarUrl;
      if (typeof window.showToast === 'function') window.showToast('Profile saved successfully.');
    } catch (error) {
      setMessage(error.message || 'Something went wrong. Please try again.', 'error');
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.removeAttribute('aria-busy');
        submitButton.textContent = submitButton.dataset.originalText || 'Save profile';
      }
    }
  });

  window.addEventListener('beforeunload', () => {
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
  });
})();
