/* ==========================================================================
   Pulse Social — Profile Page Logic (profile.html)
   ========================================================================== */

(() => {
  let viewedProfile = null;
  let avatarFile = null;
  let avatarRemoveFlag = false;
  let avatarPreviewUrl = null;
  const postsMap = new Map();

  function getTargetIdentifier() {
    const params = new URLSearchParams(window.location.search);
    const queryUser = params.get('u') || params.get('username') || params.get('id');
    if (queryUser) return queryUser.trim();

    const pathMatch = window.location.pathname.match(/^\/profile\/([^/]+)$/);
    if (pathMatch) return decodeURIComponent(pathMatch[1]);

    if (PulseUI.state.currentUser) {
      return PulseUI.state.currentUser.username;
    }
    return null;
  }

  function renderProfileHeader(user) {
    viewedProfile = user;
    document.title = `${user.fullName} (@${user.username}) — Pulse`;
    document.getElementById('profile-page-heading').textContent = user.fullName;

    const isSelf = PulseUI.state.currentUser && PulseUI.state.currentUser.id === user.id;
    const actionBtnHtml = isSelf
      ? `<button type="button" class="btn btn-secondary" id="edit-profile-btn">Edit Profile</button>`
      : `<button type="button" class="btn ${user.isFollowing ? 'btn-secondary follow-btn is-following' : 'btn-primary follow-btn'}" data-follow-user="${user.id}" data-following="${user.isFollowing ? 'true' : 'false'}">${user.isFollowing ? 'Following' : 'Follow'}</button>`;

    const container = document.getElementById('profile-card-container');
    container.innerHTML = `
      <section class="card profile-card">
        <div class="profile-cover" aria-hidden="true"></div>
        <div class="profile-body">
          <div class="profile-top-row">
            ${PulseUI.renderAvatar(user, 'avatar-lg')}
            <div>${actionBtnHtml}</div>
          </div>
          <h2 class="profile-name">${PulseUI.escapeHtml(user.fullName)}</h2>
          <div class="profile-handle">@${PulseUI.escapeHtml(user.username)}</div>
          ${user.bio ? `<p class="profile-bio">${PulseUI.escapeHtml(user.bio)}</p>` : `<p class="profile-bio" style="color:var(--text-muted); font-style:italic;">No bio added yet.</p>`}
          <div class="profile-joined">
            ${PulseUI.icons.calendar}
            <span>Joined ${PulseUI.escapeHtml(PulseUI.formatJoinDate(user.createdAt))}</span>
          </div>
          <div class="profile-stats">
            <span class="stat-item"><strong class="stat-value" id="stat-posts-count">${user.postsCount}</strong> ${user.postsCount === 1 ? 'post' : 'posts'}</span>
            <button type="button" class="stat-btn" id="open-followers-btn">
              <strong class="stat-value" id="stat-followers-count">${user.followersCount}</strong> followers
            </button>
            <button type="button" class="stat-btn" id="open-following-btn">
              <strong class="stat-value" id="stat-following-count">${user.followingCount}</strong> following
            </button>
          </div>
        </div>
      </section>
    `;

    document.getElementById('edit-profile-btn')?.addEventListener('click', openEditProfileDialog);
    document.getElementById('open-followers-btn')?.addEventListener('click', () => {
      PulseUI.openConnectionsDialog(user.username, 'followers');
    });
    document.getElementById('open-following-btn')?.addEventListener('click', () => {
      PulseUI.openConnectionsDialog(user.username, 'following');
    });
    PulseUI.bindFollowButtons(container);
  }

  async function loadProfileAndPosts() {
    const profileContainer = document.getElementById('profile-card-container');
    const postsContainer = document.getElementById('profile-posts-list');
    const identifier = getTargetIdentifier();

    if (!identifier) {
      profileContainer.innerHTML = `
        <div class="empty-state">
          <h3>Sign in to view your profile</h3>
          <p>Or search for someone to check out their posts and bio.</p>
          <button type="button" class="btn btn-primary" id="profile-signin-btn">Sign In</button>
        </div>
      `;
      postsContainer.innerHTML = '';
      document.getElementById('profile-signin-btn')?.addEventListener('click', () => PulseUI.openAuthDialog('login'));
      return;
    }

    postsContainer.innerHTML = PulseUI.renderSkeletonPosts(2);
    try {
      const { user } = await PulseAPI.getUserProfile(identifier);
      renderProfileHeader(user);

      const postData = await PulseAPI.getPosts({ username: user.username, limit: 30, offset: 0 });
      postsMap.clear();
      postsContainer.innerHTML = '';

      if (!postData.posts.length) {
        postsContainer.innerHTML = `
          <div class="empty-state">
            <h3>No posts yet</h3>
            <p>${
              PulseUI.state.currentUser && PulseUI.state.currentUser.id === user.id
                ? 'Share your first post from the home feed!'
                : `@${PulseUI.escapeHtml(user.username)} hasn't posted yet.`
            }</p>
            <a href="/" class="btn btn-secondary">Go to Feed</a>
          </div>
        `;
        return;
      }

      postData.posts.forEach((p) => {
        postsMap.set(p.id, p);
        postsContainer.insertAdjacentHTML('beforeend', PulseUI.renderPostCard(p));
      });
      PulseUI.bindPostCardEvents(postsContainer, postsMap);

      // Jump to anchored post if linked from search
      if (window.location.hash.startsWith('#post-')) {
        const targetEl = document.querySelector(window.location.hash);
        if (targetEl) {
          setTimeout(() => targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
        }
      }
    } catch (err) {
      profileContainer.innerHTML = `
        <div class="empty-state">
          <h3>Profile not found</h3>
          <p>${PulseUI.escapeHtml(err.message)}</p>
          <a href="/" class="btn btn-primary">Back to Explore</a>
        </div>
      `;
      postsContainer.innerHTML = '';
    }
  }

  function openEditProfileDialog() {
    if (!viewedProfile) return;
    avatarFile = null;
    avatarRemoveFlag = false;
    if (avatarPreviewUrl) {
      URL.revokeObjectURL(avatarPreviewUrl);
      avatarPreviewUrl = null;
    }
    document.getElementById('edit-profile-fullname').value = viewedProfile.fullName || '';
    document.getElementById('edit-profile-bio').value = viewedProfile.bio || '';
    document.getElementById('edit-profile-avatar-url').value =
      viewedProfile.avatarUrl && viewedProfile.avatarUrl.startsWith('http')
        ? viewedProfile.avatarUrl
        : '';
    document.getElementById('edit-profile-avatar-file').value = '';
    document.getElementById('edit-profile-error').classList.add('hidden');
    document.getElementById('edit-avatar-preview').innerHTML = PulseUI.renderAvatar(viewedProfile, 'avatar-lg');
    document.getElementById('edit-profile-dialog').showModal();
  }

  function setupEditProfileDialog() {
    const dialog = document.getElementById('edit-profile-dialog');
    PulseUI.enableLightDismiss(dialog);

    const fileInput = document.getElementById('edit-profile-avatar-file');
    const urlInput = document.getElementById('edit-profile-avatar-url');
    const previewWrap = document.getElementById('edit-avatar-preview');
    const removeBtn = document.getElementById('edit-avatar-remove-btn');
    const errBox = document.getElementById('edit-profile-error');

    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        errBox.textContent = 'Please select a valid image file.';
        errBox.classList.remove('hidden');
        fileInput.value = '';
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        errBox.textContent = 'Avatar image must be 5 MB or smaller.';
        errBox.classList.remove('hidden');
        fileInput.value = '';
        return;
      }
      errBox.classList.add('hidden');
      avatarFile = file;
      avatarRemoveFlag = false;
      urlInput.value = '';
      if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
      avatarPreviewUrl = URL.createObjectURL(file);
      previewWrap.innerHTML = `<span class="avatar avatar-lg"><img src="${avatarPreviewUrl}" alt="New avatar preview"></span>`;
    });

    urlInput.addEventListener('input', () => {
      const val = urlInput.value.trim();
      avatarFile = null;
      avatarRemoveFlag = false;
      fileInput.value = '';
      const valid = PulseUI.safeUrl(val);
      if (valid) {
        previewWrap.innerHTML = `<span class="avatar avatar-lg"><img src="${PulseUI.escapeHtml(valid)}" alt="Avatar preview"></span>`;
      } else {
        previewWrap.innerHTML = PulseUI.renderAvatar({ ...viewedProfile, avatarUrl: '' }, 'avatar-lg');
      }
    });

    removeBtn.addEventListener('click', () => {
      avatarFile = null;
      avatarRemoveFlag = true;
      fileInput.value = '';
      urlInput.value = '';
      previewWrap.innerHTML = PulseUI.renderAvatar({ ...viewedProfile, avatarUrl: '' }, 'avatar-lg');
    });

    document.getElementById('edit-profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.classList.add('hidden');
      const fullName = document.getElementById('edit-profile-fullname').value.trim();
      const bio = document.getElementById('edit-profile-bio').value.trim();
      const avatarUrl = urlInput.value.trim();
      const submitBtn = document.getElementById('edit-profile-submit');

      if (fullName.length < 2) {
        errBox.textContent = 'Full name must be at least 2 characters.';
        errBox.classList.remove('hidden');
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';
      try {
        const fd = new FormData();
        fd.append('fullName', fullName);
        fd.append('bio', bio);
        if (avatarFile) {
          fd.append('avatar', avatarFile);
        } else if (avatarRemoveFlag) {
          fd.append('removeAvatar', 'true');
        } else if (avatarUrl) {
          fd.append('avatarUrl', avatarUrl);
        }

        const data = await PulseAPI.updateProfile(fd);
        PulseUI.state.currentUser = data.user;
        PulseUI.updateShellAuthUI();
        dialog.close();
        await loadProfileAndPosts();
        PulseUI.showToast('Profile updated!', 'success');
      } catch (err) {
        errBox.textContent = err.message || 'Could not update profile.';
        errBox.classList.remove('hidden');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Save Profile';
      }
    });
  }

  function setupCallbacks() {
    PulseUI.state.onAuthChange = () => {
      loadProfileAndPosts();
      PulseUI.loadSuggestedUsers('suggested-users-list');
    };

    PulseUI.state.onPostChange = (action, post) => {
      if (action === 'update' && post) {
        postsMap.set(post.id, post);
        const existing = document.getElementById(`post-${post.id}`);
        if (existing) {
          const temp = document.createElement('div');
          temp.innerHTML = PulseUI.renderPostCard(post);
          const nextEl = temp.firstElementChild;
          existing.replaceWith(nextEl);
          PulseUI.bindPostCardEvents(nextEl.parentElement, postsMap);
        }
      } else if (action === 'delete' && post) {
        postsMap.delete(post.id);
        document.getElementById(`post-${post.id}`)?.remove();
        if (viewedProfile) {
          viewedProfile.postsCount = Math.max(0, viewedProfile.postsCount - 1);
          const countEl = document.getElementById('stat-posts-count');
          if (countEl) countEl.textContent = String(viewedProfile.postsCount);
        }
      }
    };

    PulseUI.state.onFollowChange = (userId, data) => {
      if (viewedProfile && viewedProfile.id === userId) {
        viewedProfile.isFollowing = data.isFollowing;
        viewedProfile.followersCount = data.followersCount;
        const fc = document.getElementById('stat-followers-count');
        if (fc) fc.textContent = String(data.followersCount);
      } else if (
        viewedProfile &&
        PulseUI.state.currentUser &&
        viewedProfile.id === PulseUI.state.currentUser.id
      ) {
        viewedProfile.followingCount = data.myFollowingCount;
        const fg = document.getElementById('stat-following-count');
        if (fg) fg.textContent = String(data.myFollowingCount);
      }
    };
  }

  document.addEventListener('DOMContentLoaded', async () => {
    setupCallbacks();
    setupEditProfileDialog();
    PulseUI.setupSearch('search-input', 'search-results', 'search-clear-btn');

    await PulseUI.initAuth();
    await loadProfileAndPosts();
    PulseUI.loadSuggestedUsers('suggested-users-list');
  });
})();
