/* ==========================================================================
   Tarik (ታሪክ) — Feed Page Logic (index.html)
   ========================================================================== */

(() => {
  const PAGE_SIZE = 4;
  let activeFeed = 'explore';
  let nextOffset = 0;
  let hasMore = false;
  let isLoading = false;
  const postsMap = new Map();

  let selectedImageFile = null;
  let previewObjectUrl = null;

  function renderComposerState() {
    const user = TarikUI.state.currentUser;
    const composerCard = document.getElementById('composer-card');
    const authBanner = document.getElementById('auth-banner');
    const avatarEl = document.getElementById('composer-avatar');

    if (user) {
      authBanner.classList.add('hidden');
      composerCard.classList.remove('hidden');
      avatarEl.innerHTML = TarikUI.renderAvatar(user);
    } else {
      composerCard.classList.add('hidden');
      authBanner.classList.remove('hidden');
    }
  }

  function clearSelectedImage() {
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = null;
    }
    selectedImageFile = null;
    const fileInput = document.getElementById('post-image-file');
    if (fileInput) fileInput.value = '';
    const urlInput = document.getElementById('post-image-url');
    if (urlInput) urlInput.value = '';
    document.getElementById('composer-preview').classList.add('hidden');
    document.getElementById('composer-preview-img').src = '';
  }

  function setActiveFeed(feed) {
    activeFeed = feed === 'following' ? 'following' : 'explore';
    document.querySelectorAll('[data-feed-tab]').forEach((tab) => {
      const selected = tab.dataset.feedTab === activeFeed;
      tab.setAttribute('aria-selected', String(selected));
    });
    document.querySelectorAll('[data-nav-feed]').forEach((nav) => {
      nav.classList.toggle('active', nav.dataset.navFeed === activeFeed);
    });
    loadFeed(true);
  }

  async function loadFeed(reset = false) {
    if (isLoading) return;
    const feedList = document.getElementById('feed-list');
    const loadMoreWrap = document.getElementById('load-more-wrap');
    const loadMoreBtn = document.getElementById('load-more-btn');

    if (reset) {
      nextOffset = 0;
      hasMore = false;
      postsMap.clear();
      loadMoreWrap.classList.add('hidden');
    }

    if (activeFeed === 'following' && !TarikUI.state.currentUser) {
      feedList.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>
          </div>
          <h3>Sign in to see your Following feed</h3>
          <p>Follow creators and friends to keep up with their latest posts in one calm timeline.</p>
          <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" id="empty-signin-btn">Sign In</button>
            <button type="button" class="btn btn-secondary" id="empty-explore-btn">Browse Explore</button>
          </div>
        </div>
      `;
      document.getElementById('empty-signin-btn')?.addEventListener('click', () => TarikUI.openAuthDialog('login'));
      document.getElementById('empty-explore-btn')?.addEventListener('click', () => setActiveFeed('explore'));
      return;
    }

    isLoading = true;
    if (reset) {
      feedList.innerHTML = TarikUI.renderSkeletonPosts(3);
    } else {
      loadMoreBtn.disabled = true;
      loadMoreBtn.textContent = 'Loading...';
    }

    try {
      const data = await TarikAPI.getPosts({
        feed: activeFeed,
        limit: PAGE_SIZE,
        offset: reset ? 0 : nextOffset,
      });

      if (reset) {
        feedList.innerHTML = '';
      }

      if (reset && !data.posts.length) {
        if (activeFeed === 'following') {
          feedList.innerHTML = `
            <div class="empty-state">
              <div class="empty-state-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>
              </div>
              <h3>Your Following feed is quiet</h3>
              <p>Follow storytellers and historians from Explore to see their posts right here.</p>
              <button type="button" class="btn btn-primary" id="empty-go-explore">Explore Posts</button>
            </div>
          `;
          document.getElementById('empty-go-explore')?.addEventListener('click', () => setActiveFeed('explore'));
        } else {
          feedList.innerHTML = `
            <div class="empty-state">
              <h3>No posts yet</h3>
              <p>Be the first to share a piece of Ethiopian history or heritage on Tarik!</p>
            </div>
          `;
        }
        loadMoreWrap.classList.add('hidden');
        return;
      }

      data.posts.forEach((post) => {
        postsMap.set(post.id, post);
        feedList.insertAdjacentHTML('beforeend', TarikUI.renderPostCard(post));
      });
      TarikUI.bindPostCardEvents(feedList, postsMap);

      hasMore = Boolean(data.hasMore);
      nextOffset = data.nextOffset ?? nextOffset + data.posts.length;
      loadMoreWrap.classList.toggle('hidden', !hasMore);
    } catch (err) {
      if (reset) {
        feedList.innerHTML = `
          <div class="empty-state">
            <h3>Could not load posts</h3>
            <p>${TarikUI.escapeHtml(err.message)}</p>
            <button type="button" class="btn btn-secondary" id="retry-feed-btn">Try Again</button>
          </div>
        `;
        document.getElementById('retry-feed-btn')?.addEventListener('click', () => loadFeed(true));
      } else {
        TarikUI.showToast(err.message || 'Could not load more posts.', 'error');
      }
    } finally {
      isLoading = false;
      loadMoreBtn.disabled = false;
      loadMoreBtn.textContent = 'Load more posts';
    }
  }

  function setupComposer() {
    const form = document.getElementById('composer-form');
    const textarea = document.getElementById('post-content-input');
    const charCount = document.getElementById('composer-char-count');
    const fileInput = document.getElementById('post-image-file');
    const urlToggleBtn = document.getElementById('toggle-url-btn');
    const urlRow = document.getElementById('composer-url-row');
    const urlInput = document.getElementById('post-image-url');
    const preview = document.getElementById('composer-preview');
    const previewImg = document.getElementById('composer-preview-img');
    const removeImgBtn = document.getElementById('composer-remove-img');
    const errBox = document.getElementById('composer-error');
    const submitBtn = document.getElementById('composer-submit-btn');

    const updateCharCount = () => {
      const len = textarea.value.length;
      charCount.textContent = `${len} / 1500`;
      charCount.classList.toggle('warn', len > 1300 && len <= 1500);
      charCount.classList.toggle('over', len > 1500);
    };
    textarea.addEventListener('input', updateCharCount);

    document.getElementById('composer-photo-btn').addEventListener('click', () => {
      fileInput.click();
    });

    fileInput.addEventListener('change', () => {
      errBox.classList.add('hidden');
      const file = fileInput.files?.[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        errBox.textContent = 'Please select a valid image file (JPEG, PNG, WebP, or GIF).';
        errBox.classList.remove('hidden');
        fileInput.value = '';
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        errBox.textContent = 'Image must be 5 MB or smaller.';
        errBox.classList.remove('hidden');
        fileInput.value = '';
        return;
      }
      if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
      selectedImageFile = file;
      previewObjectUrl = URL.createObjectURL(file);
      urlInput.value = '';
      urlRow.classList.add('hidden');
      previewImg.src = previewObjectUrl;
      preview.classList.remove('hidden');
    });

    urlToggleBtn.addEventListener('click', () => {
      urlRow.classList.toggle('hidden');
      if (!urlRow.classList.contains('hidden')) urlInput.focus();
    });

    urlInput.addEventListener('input', () => {
      const val = urlInput.value.trim();
      if (selectedImageFile) {
        selectedImageFile = null;
        fileInput.value = '';
      }
      const valid = TarikUI.safeUrl(val);
      if (valid) {
        previewImg.src = valid;
        preview.classList.remove('hidden');
      } else {
        preview.classList.add('hidden');
      }
    });

    removeImgBtn.addEventListener('click', clearSelectedImage);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.classList.add('hidden');
      if (!TarikUI.state.currentUser) {
        TarikUI.openAuthDialog('login');
        return;
      }
      const content = textarea.value.trim();
      const imageUrl = urlInput.value.trim();

      if (!content && !selectedImageFile && !imageUrl) {
        errBox.textContent = 'Write something or attach an image before publishing.';
        errBox.classList.remove('hidden');
        textarea.focus();
        return;
      }
      if (content.length > 1500) {
        errBox.textContent = 'Post text cannot exceed 1,500 characters.';
        errBox.classList.remove('hidden');
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Publishing...';
      try {
        const fd = new FormData();
        fd.append('content', content);
        if (selectedImageFile) {
          fd.append('image', selectedImageFile);
        } else if (imageUrl) {
          fd.append('imageUrl', imageUrl);
        }
        const data = await TarikAPI.createPost(fd);
        form.reset();
        clearSelectedImage();
        urlRow.classList.add('hidden');
        updateCharCount();

        if (activeFeed === 'following') {
          setActiveFeed('explore');
        } else {
          const feedList = document.getElementById('feed-list');
          const empty = feedList.querySelector('.empty-state');
          if (empty) empty.remove();
          postsMap.set(data.post.id, data.post);
          feedList.insertAdjacentHTML('afterbegin', TarikUI.renderPostCard(data.post));
          TarikUI.bindPostCardEvents(feedList, postsMap);
          nextOffset += 1;
        }
        TarikUI.showToast('Post published!', 'success');
      } catch (err) {
        errBox.textContent = err.message || 'Could not publish post.';
        errBox.classList.remove('hidden');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Publish';
      }
    });

    // Focus composer CTA from sidebar/mobile nav
    document.querySelectorAll('[data-focus-composer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!TarikUI.state.currentUser) {
          TarikUI.openAuthDialog('login');
          return;
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setTimeout(() => textarea.focus(), 180);
      });
    });
  }

  function setupCallbacks() {
    TarikUI.state.onAuthChange = () => {
      renderComposerState();
      loadFeed(true);
      TarikUI.loadSuggestedUsers('suggested-users-list');
    };

    TarikUI.state.onPostChange = (action, post) => {
      if (action === 'update' && post) {
        postsMap.set(post.id, post);
        const existingEl = document.getElementById(`post-${post.id}`);
        if (existingEl) {
          const temp = document.createElement('div');
          temp.innerHTML = TarikUI.renderPostCard(post);
          const nextEl = temp.firstElementChild;
          existingEl.replaceWith(nextEl);
          TarikUI.bindPostCardEvents(nextEl.parentElement, postsMap);
        }
      } else if (action === 'delete' && post) {
        postsMap.delete(post.id);
        document.getElementById(`post-${post.id}`)?.remove();
        nextOffset = Math.max(0, nextOffset - 1);
      }
    };

    TarikUI.state.onFollowChange = (userId, data) => {
      postsMap.forEach((p) => {
        if (p.userId === userId) {
          p.author.isFollowing = data.isFollowing;
        }
      });
      if (activeFeed === 'following') {
        loadFeed(true);
      }
    };
  }

  document.addEventListener('DOMContentLoaded', async () => {
    setupCallbacks();
    setupComposer();

    // Feed tabs
    document.querySelectorAll('[data-feed-tab]').forEach((btn) => {
      btn.addEventListener('click', () => setActiveFeed(btn.dataset.feedTab));
    });
    document.querySelectorAll('[data-nav-feed]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        setActiveFeed(btn.dataset.navFeed);
      });
    });

    // Auth banner buttons
    document.getElementById('banner-signin-btn')?.addEventListener('click', () => TarikUI.openAuthDialog('login'));
    document.getElementById('banner-register-btn')?.addEventListener('click', () => TarikUI.openAuthDialog('register'));

    // Load more
    document.getElementById('load-more-btn').addEventListener('click', () => loadFeed(false));

    // Search (desktop + mobile)
    TarikUI.setupSearch('search-input', 'search-results', 'search-clear-btn');
    TarikUI.setupSearch('mobile-search-input', 'mobile-search-results', 'mobile-search-clear-btn');

    await TarikUI.initAuth();
    renderComposerState();

    const params = new URLSearchParams(window.location.search);
    const initialFeed = params.get('feed') === 'following' ? 'following' : 'explore';
    setActiveFeed(initialFeed);
    TarikUI.loadSuggestedUsers('suggested-users-list');
  });
})();
