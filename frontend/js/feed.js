/**
 * @fileoverview Gestion de l'affichage du fil d'actualité et des interactions.
 * Fonctionne comme une "vue" importée par le routeur SPA.
 */

import {
  getFeedPosts,
  toggleLike,
  toggleDislike,
  sharePost,
  republishPost,
  addComment,
  reportComment,
  toggleCommentLike,
  toggleCommentDislike,
  toggleSavedPost, DEFAULT_AVATAR,
} from './api.js';
import { showPostModal } from './post-modal.js';
import { openReportDialog } from './report-dialog.js';
import { attachMediaFallback } from './media-fallback.js';
import {showToast} from './toast.js';
import {addNotification} from './notification.js';

/**
 * Échappe les caractères HTML pour éviter les injections XSS.
 * @param {string} text Texte à échapper.
 * @return {string} Texte échappé.
 */
function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Construit le lien vers le profil d'un utilisateur.
 * @param {string} username Nom d'utilisateur.
 * @return {string} Hash de la route du profil.
 */
function getProfileHref(username) {
  return `#/profile?user=${encodeURIComponent(username)}`;
}

/**
 * Génère une légende en transformant les hashtags en liens vers la page
 * Tendances (filtre pré-appliqué) et les mentions en liens vers le profil.
 * @param {string} caption Légende de la publication.
 * @return {string} Légende sécurisée et interactive.
 */
function createCaptionHtml(caption) {
  return escapeHtml(caption)
    .replace(
      /(^|\s)(#[\p{L}\p{N}_]+)/gu,
      '$1<a class="caption-hashtag" href="#/explore?tag=$2">$2</a>',
    )
    .replace(
      /(^|\s)@([\p{L}\p{N}_.]*[\p{L}\p{N}_])/gu,
      (match, prefix, username) =>
        `${prefix}<a class="caption-mention" href="${getProfileHref(username)}">@${username}</a>`,
    );
}

/**
 * Libellé du bouton d'accès aux commentaires.
 * @param {number} count Nombre de commentaires.
 * @return {string} « Pas de commentaire » s'il n'y en a aucun.
 */
function commentsLabel(count) {
  if (count === 0) return 'Pas de commentaire';
  return `Voir les ${count} commentaire${count > 1 ? 's' : ''}`;
}

/**
 * Génère le balisage HTML d'un commentaire.
 * @param {Object} comment Objet représentant le commentaire.
 * @return {string} Chaîne HTML du commentaire.
 */
function createCommentElement(comment) {
  const aime = Boolean(comment.liked);
  const deteste = Boolean(comment.disliked);

  return `
    <div class="comment-item" data-comment-id="${comment.id}">
      <a class="comment-author" href="${getProfileHref(comment.author)}">${escapeHtml(comment.author)}</a>
      <span class="comment-text">${escapeHtml(comment.text)}</span>
      <span class="comment-actions">
        <button class="btn-comment-like${aime ? ' active' : ''}"
                data-comment-id="${comment.id}" title="J'aime ce commentaire">👍</button>
        <button class="btn-comment-dislike${deteste ? ' active' : ''}"
                data-comment-id="${comment.id}" title="Je n'aime pas ce commentaire">👎</button>
        <button class="btn-comment-report" data-comment-id="${comment.id}"
                title="Signaler ce commentaire" aria-label="Signaler ce commentaire">🚩</button>
      </span>
    </div>
  `;
}

/**
 * Génère le balisage HTML d'une publication.
 * @param {Object} post Objet représentant la publication.
 * @return {string} Chaîne HTML du composant post-card.
 */
function createPostElement(post) {
  const mediaHtml = post.isVideo
    ? `<video controls src="${post.mediaUrl}" class="post-media-clickable" data-post-id="${post.id}"></video>`
    : `<img src="${post.mediaUrl}" alt="Publication de ${post.author}" class="post-media-clickable" data-post-id="${post.id}">`;

  const commentsHtml = post.comments.map(createCommentElement).join('');
  const commentsCount = post.comments.length;

  const likedClass = post.liked ? ' active' : '';
  const dislikedClass = post.disliked ? ' active' : '';

  return `
    <article class="post-card" data-post-id="${post.id}" data-author="${escapeHtml(post.author)}">
      <header class="post-header">
        <a class="post-user" href="${getProfileHref(post.author)}" title="Voir le profil de ${escapeHtml(post.author)}">
          <img src="${escapeHtml(post.avatar || DEFAULT_AVATAR)}" alt="${escapeHtml(post.author)}" class="avatar">
          <span class="username">${escapeHtml(post.author)}</span>
        </a>
        <button class="btn-report" title="Signaler la publication">Signaler</button>
      </header>

      <div class="post-media-container">
        ${mediaHtml}
      </div>

      <div class="post-actions">
        <button class="action-btn btn-like${likedClass}" title="J'aime">
          <span class="action-icon">👍</span>
          <span class="like-count">${post.likesCount}</span>
        </button>
        <button class="action-btn btn-dislike${dislikedClass}" title="Je n'aime pas">
          <span class="action-icon">👎</span>
          <span class="dislike-count">${post.dislikesCount}</span>
        </button>
        ${post.republished ? '' : '<button class="action-btn btn-republish" title="Republier">🔄 Republier</button>'}
        <button class="action-btn btn-save${post.saved ? ' active' : ''}" title="Enregistrer">🔖</button>
        <button class="action-btn btn-comments-toggle" title="Commentaires">
          💬 <span class="comments-count">${commentsCount}</span>
        </button>
      </div>

      <div class="post-body">
        <div class="post-likes"><span class="like-count">${post.likesCount}</span> J'aime</div>
        <p class="post-caption">
          <a class="post-author-link" href="${getProfileHref(post.author)}"><strong>${escapeHtml(post.author)}</strong></a> ${createCaptionHtml(post.caption)}
        </p>
        <button class="btn-view-comments"${commentsCount === 0 ? ' disabled aria-disabled="true"' : ''}>
          ${commentsLabel(commentsCount)}
        </button>
        <time class="post-time">${post.createdAt}</time>
      </div>

      <section class="comments-section">
        <div class="comments-list">
          ${commentsHtml}
        </div>
        <form class="comment-form" data-post-id="${post.id}">
          <input
            type="text"
            class="comment-input"
            placeholder="Ajouter un commentaire..."
            maxlength="500"
            required>
          <button type="submit" class="btn-send-comment">Publier</button>
        </form>
      </section>
    </article>
  `;
}

/**
 * Gère le clic sur le bouton "J'aime" d'une publication.
 * @param {HTMLElement} article Élément <article> de la publication.
 * @param {number} postId Identifiant de la publication.
 */
async function handleLike(article, postId) {
  const likeBtn = article.querySelector('.btn-like');
  const isCurrentlyLiked = likeBtn.classList.contains('active');
  const newLikedState = !isCurrentlyLiked;

  likeBtn.classList.toggle('active', newLikedState);
  likeBtn.disabled = true;

  try {
    const result = await toggleLike(postId, newLikedState);
    article.querySelector('.like-count').textContent = result.likesCount;
    const dislikeBtn = article.querySelector('.btn-dislike');
    // Boolean() : toggle(x, undefined) inverserait l'état au lieu de le forcer.
    dislikeBtn.classList.toggle('active', Boolean(result.disliked));
    article.querySelector('.dislike-count').textContent = result.dislikesCount;

    const postAuthor = article.dataset.author;
    if (newLikedState) {
      addNotification('like', `Vous avez aimé la publication de ${postAuthor}`, {postId});
    }

    // Émettre l'événement Socket.io en cas d'ajout de "Like"
    if (newLikedState && window.socket) {
      const currentPseudo = localStorage.getItem('instaclone_user') || 'Moi';
      window.socket.emit('like_post', {
        postId: postId,
        author: postAuthor,
        likedBy: currentPseudo,
      });
    }
  } catch (error) {
    likeBtn.classList.toggle('active', isCurrentlyLiked);
    console.error('Erreur lors du like :', error);
  } finally {
    likeBtn.disabled = false;
  }
}

/**
 * Gère le clic sur le bouton "Je n'aime pas" d'une publication.
 * @param {HTMLElement} article Élément <article> de la publication.
 * @param {number} postId Identifiant de la publication.
 */
async function handleDislike(article, postId) {
  const dislikeBtn = article.querySelector('.btn-dislike');
  const isCurrentlyDisliked = dislikeBtn.classList.contains('active');
  const newDislikedState = !isCurrentlyDisliked;

  dislikeBtn.classList.toggle('active', newDislikedState);
  dislikeBtn.disabled = true;

  try {
    const result = await toggleDislike(postId, newDislikedState);
    article.querySelector('.dislike-count').textContent = result.dislikesCount;

    if (newDislikedState) {
      addNotification(
        'dislike',
        `Vous n'avez pas aimé la publication de ${article.dataset.author}`,
        {postId},
      );
    }
    const likeBtn = article.querySelector('.btn-like');
    likeBtn.classList.toggle('active', Boolean(result.liked));
    article.querySelector('.like-count').textContent = result.likesCount;
  } catch (error) {
    dislikeBtn.classList.toggle('active', isCurrentlyDisliked);
    console.error('Erreur lors du dislike :', error);
  } finally {
    dislikeBtn.disabled = false;
  }
}

/**
 * Gère le clic sur le bouton "Republier" d'une publication.
 * Une fois republiée, la publication n'affiche plus le bouton.
 * @param {HTMLElement} article Élément <article> de la publication.
 * @param {number} postId Identifiant de la publication.
 */
async function handleRepublish(article, postId) {
  const republishBtn = article.querySelector('.btn-republish');
  if (republishBtn) republishBtn.disabled = true;

  try {
    await republishPost(postId);
    addNotification('republish', 'Vous avez republié une publication', {postId});
    showToast('Publication republiée avec succès !', 'success');
    if (republishBtn) republishBtn.remove();
  } catch (error) {
    if (republishBtn) republishBtn.disabled = false;
    console.error('Erreur lors de la republication :', error);
    showToast('Échec de la republication', 'error');
  }
}

/**
 * Gère l'enregistrement ou le retrait d'une publication.
 * @param {HTMLElement} article Élément <article> de la publication.
 * @param {number} postId Identifiant de la publication.
 */
async function handleSave(article, postId) {
  const saveBtn = article.querySelector('.btn-save');
  const saved = !saveBtn.classList.contains('active');
  saveBtn.disabled = true;

  try {
    await toggleSavedPost(postId, saved);
    saveBtn.classList.toggle('active', saved);
    if (saved) {
      addNotification('save', 'Vous avez enregistré une publication', {postId});
    }
  } catch (error) {
    console.error("Erreur lors de l'enregistrement :", error);
  } finally {
    saveBtn.disabled = false;
  }
}

/**
 * Gère le clic sur le bouton "Signaler" d'une publication : ouvre le menu
 * de signalement partagé avec le modal de détail.
 * @param {HTMLElement} article Élément <article> de la publication.
 * @param {number} postId Identifiant de la publication.
 */
function handleReport(article, postId) {
  openReportDialog(postId, () => {
    const reportBtn = article.querySelector('.btn-report');
    reportBtn.textContent = 'Signalée ✓';
    reportBtn.disabled = true;
  });
}

/**
 * Affiche ou masque la section des commentaires d'une publication.
 * @param {HTMLElement} article Élément <article> de la publication.
 */
function toggleComments(article) {
  const section = article.querySelector('.comments-section');
  if (!section) return;
  // Seule la liste se replie : le champ de saisie reste toujours accessible.
  const liste = section.querySelector('.comments-list');
  if (liste) liste.classList.toggle('hidden');
}

/**
 * Gère la soumission du formulaire d'ajout de commentaire.
 * @param {HTMLElement} article Élément <article> de la publication.
 * @param {number} postId Identifiant de la publication.
 * @param {string} text Contenu du commentaire.
 */
async function handleAddComment(article, postId, text) {
  const form = article.querySelector('.comment-form');
  const input = article.querySelector('.comment-input');
  const commentsList = article.querySelector('.comments-list');
  const countSpan = article.querySelector('.comments-count');

  form.querySelector('.btn-send-comment').disabled = true;

  try {
    const newComment = await addComment(postId, text);
    addNotification(
      'comment',
      `Vous avez commenté la publication de ${article.dataset.author}`,
      {postId},
    );
    const commentHtml = createCommentElement(newComment);
    commentsList.insertAdjacentHTML('beforeend', commentHtml);

    const currentCount = parseInt(countSpan.textContent, 10) || 0;
    const newCount = currentCount + 1;
    countSpan.textContent = newCount;

    const viewBtn = article.querySelector('.btn-view-comments');
    if (viewBtn) {
      viewBtn.textContent = commentsLabel(newCount);
    }

    input.value = '';
  } catch (error) {
    console.error("Erreur lors de l'ajout du commentaire :", error);
    showToast("Échec de l'ajout du commentaire", 'error');
  } finally {
    form.querySelector('.btn-send-comment').disabled = false;
  }
}

/**
 * Met en place la délégation d'événements sur le conteneur des publications.
 * @param {HTMLElement} container Élément conteneur des publications.
 */
function setupEventDelegation(container) {
  container.addEventListener('click', async (event) => {
    // Les hashtags des légendes filtrent la page Tendances.
    const hashtagLink = event.target.closest('.caption-hashtag');
    if (hashtagLink) return; // navigation naturelle via href="#/explore?tag=…"

    const article = event.target.closest('.post-card');
    if (!article) return;

    const postId = parseInt(article.dataset.postId, 10);

    if (event.target.closest('.btn-like')) {
      handleLike(article, postId);
      return;
    }

    if (event.target.closest('.btn-dislike')) {
      handleDislike(article, postId);
      return;
    }

    if (event.target.closest('.btn-republish')) {
      handleRepublish(article, postId);
      return;
    }

    if (event.target.closest('.btn-save')) {
      handleSave(article, postId);
      return;
    }

    if (event.target.closest('.btn-report')) {
      handleReport(article, postId);
      return;
    }

    if (
      event.target.closest('.btn-comments-toggle') ||
      event.target.closest('.btn-view-comments')
    ) {
      toggleComments(article);
      return;
    }

    const btnAime = event.target.closest('.btn-comment-like');
    if (btnAime) {
      const item = btnAime.closest('.comment-item');
      const aime = !btnAime.classList.contains('active');
      btnAime.classList.toggle('active', aime);
      // Une seule réaction à la fois, et elle est enregistrée côté serveur.
      item?.querySelector('.btn-comment-dislike')?.classList.remove('active');

      const commentId = parseInt(item?.dataset.commentId, 10);
      if (commentId) {
        toggleCommentLike(commentId, aime).catch((erreur) => {
          console.warn('Réaction non enregistrée :', erreur.message);
        });
      }
      return;
    }

    const btnDeteste = event.target.closest('.btn-comment-dislike');
    if (btnDeteste) {
      const item = btnDeteste.closest('.comment-item');
      const deteste = !btnDeteste.classList.contains('active');
      btnDeteste.classList.toggle('active', deteste);
      item?.querySelector('.btn-comment-like')?.classList.remove('active');

      const commentId = parseInt(item?.dataset.commentId, 10);
      if (commentId) {
        toggleCommentDislike(commentId, deteste).catch((erreur) => {
          console.warn('Réaction non enregistrée :', erreur.message);
        });
      }
      return;
    }

    const btnSignale = event.target.closest('.btn-comment-report');
    if (btnSignale) {
      const commentId = parseInt(btnSignale.dataset.commentId, 10);
      btnSignale.disabled = true;
      try {
        await reportComment(commentId, 'Signalement de commentaire');
        addNotification('report', 'Vous avez signalé un commentaire', {postId});
        btnSignale.textContent = '✅';
        btnSignale.title = 'Commentaire signalé';
        showToast('Commentaire signalé.', 'success');
      } catch (erreur) {
        btnSignale.disabled = false;
        showToast(erreur.message || 'Signalement impossible.', 'error');
      }
      return;
    }
  });

  container.addEventListener('submit', (event) => {
    if (!event.target.classList.contains('comment-form')) return;

    event.preventDefault();
    const article = event.target.closest('.post-card');
    const postId = parseInt(article.dataset.postId, 10);
    const input = event.target.querySelector('.comment-input');
    const text = input.value.trim();

    if (text) {
      handleAddComment(article, postId, text);
    }
  });
}

/**
 * Rend le squelette HTML de la vue Fil d'actualité.
 * @return {string} HTML de la vue.
 */
export function render() {
  return `<div class="feed-container"><section id="posts-container" class="posts-list"></section></div>`;
}

/** Écouteur courant de « post-republished » (évite l'accumulation). */
let republishedListener = null;

/**
 * Monte la vue : récupère les publications et installe les listeners.
 */
export async function mount() {
  const container = document.getElementById('posts-container');
  if (!container) return;

  // Republication depuis le modal : retire le bouton de la carte du fil.
  if (republishedListener) {
    window.removeEventListener('post-republished', republishedListener);
  }
  republishedListener = (event) => {
    const btn = container.querySelector(
      `.post-card[data-post-id="${event.detail.postId}"] .btn-republish`,
    );
    if (btn) btn.remove();
  };
  window.addEventListener('post-republished', republishedListener);

  const posts = await getFeedPosts();
  container.innerHTML = posts.map(createPostElement).join('');

  // Dégradé de remplacement si une image locale est manquante
  attachMediaFallback(container);

  setupEventDelegation(container);

  // Ajouter les event listeners pour ouvrir le modal
  posts.forEach((post) => {
    const mediaElements = document.querySelectorAll(`[data-post-id="${post.id}"].post-media-clickable`);
    mediaElements.forEach((media) => {
      media.style.cursor = 'pointer';
      media.addEventListener('click', () => {
        showPostModal(post);
      });
    });
  });
}
