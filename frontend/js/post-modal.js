/**
 * @fileoverview Modal pour afficher les détails d'une publication.
 */

import {
  toggleLike, toggleDislike, toggleSavedPost, republishPost, reportPost,
  reportComment, toggleCommentLike, toggleCommentDislike,
  getPostById, DEFAULT_AVATAR,
} from './api.js';
import { attachMediaFallback } from './media-fallback.js';
import { openReportDialog } from './report-dialog.js';
import {showToast} from './toast.js';
import {addNotification} from './notification.js';

/**
 * Échappe les caractères HTML.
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
 * Libellé du bouton « Enregistrer » selon l'état de la publication.
 * @param {boolean} saved Publication déjà enregistrée.
 * @return {string} Texte du bouton.
 */
function saveButtonLabel(saved) {
  return saved ? '🔖 Enregistrée' : '🔖 Enregistrer';
}

/**
 * Ouvre le modal avec les détails d'une publication.
 * @param {Object} partialPost Données de la publication.
 */
let modalOpenToken = 0;

export function showPostModal(partialPost) {
  // Protection anti-doublon : si un modal est déjà ouvert, on le ferme
  // d'abord. Cela évite les empilements quand on clique rapidement
  // sur plusieurs publications (IDs dupliqués, listeners qui
  // s'accumulent, impression de freeze).
  const existing = document.getElementById('post-modal-overlay');
  if (existing) {
    existing.remove();
  }

  const myToken = ++modalOpenToken;

  // Fetch full post data — profile/explore pass partial objects
  // (id/mediaUrl only) that lack comments, caption, likesCount, etc.
  // Falls back to the partial data if the fetch fails.
  getPostById(partialPost.id)
    .then((freshPost) => {
      if (myToken !== modalOpenToken) return;
      renderModal(freshPost);
    })
    .catch((error) => {
      if (myToken !== modalOpenToken) return;
      console.error('Impossible de récupérer le post complet:', error);
      renderModal(partialPost);
    });
}

/**
 * Génère et insère le HTML du modal avec les données complètes du post.
 * @param {Object} post Données complètes de la publication.
 */
function renderModal(post) {
  // Crée le HTML du modal
  const modalHtml = `
    <div class="post-modal-overlay" id="post-modal-overlay">
      <div class="post-modal-content" id="post-modal-content">
        <button class="post-modal-close" id="post-modal-close" title="Fermer">✕</button>
        
        <div class="post-modal-body">
          <div class="post-modal-media">
            ${post.isVideo
              ? `<video controls src="${post.mediaUrl}" class="modal-media"></video>`
              : `<img src="${post.mediaUrl}" alt="Publication" class="modal-media">`
            }
          </div>
          
          <div class="post-modal-sidebar">
            <div class="post-modal-header">
              ${post.author
                ? `<a class="modal-user-link" href="${getProfileHref(post.author)}" title="Voir le profil de ${escapeHtml(post.author)}">
                    <img src="${escapeHtml(post.avatar || DEFAULT_AVATAR)}" alt="${escapeHtml(post.author)}" class="modal-avatar">
                    <span class="modal-author">${escapeHtml(post.author)}</span>
                  </a>`
                : ''
              }
            </div>
            
            <div class="post-modal-caption">
              <p>${escapeHtml(post.caption || '')}</p>
            </div>
            
            <div class="post-modal-comments" id="post-modal-comments">
              ${(post.comments || []).map(comment => `
                <div class="modal-comment" data-comment-id="${comment.id}">
                  <a class="comment-author" href="${getProfileHref(comment.author)}">${escapeHtml(comment.author)}</a>
                  <span class="comment-text">${escapeHtml(comment.text)}</span>
                  ${commentActionsHtml(comment)}
                </div>
              `).join('')}
            </div>
            
            <div class="post-modal-actions">
              <button class="btn-modal-like${post.liked ? ' active' : ''}" data-post-id="${post.id}" title="J'aime">
                ❤️ <span class="modal-like-count">${post.likesCount || 0}</span>
              </button>
              <button class="btn-modal-dislike${post.disliked ? ' active' : ''}" data-post-id="${post.id}" title="Je n'aime pas">
                👎 <span class="modal-dislike-count">${post.dislikesCount || 0}</span>
              </button>
              <button class="btn-modal-save${post.saved ? ' active' : ''}" data-post-id="${post.id}" title="Enregistrer">
                ${saveButtonLabel(post.saved)}
              </button>
              ${post.republished ? '' : `<button class="btn-modal-republish" data-post-id="${post.id}" title="Republier">
                🔄 Republier
              </button>`}
              <button class="btn-modal-report" data-post-id="${post.id}" title="Signaler">
                🚩 Signaler
              </button>
            </div>
            
            <div class="post-modal-meta">
              <span>${escapeHtml(post.createdAt || '')}</span>
              <span>${post.visibility || ''}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
  
  // Ajoute le modal au DOM
  document.body.insertAdjacentHTML('beforeend', modalHtml);

  // Dégradé de remplacement si le média local est manquant
  const modalContent = document.getElementById('post-modal-content');
  if (modalContent) attachMediaFallback(modalContent);
  
  // Fonction pour mettre à jour le modal avec les données fraîches
  async function updateModalData() {
    try {
      const freshPost = await getPostById(post.id);
      // L'API réelle ne renvoie pas l'état « enregistré » : on garde le
      // dernier état connu plutôt que de le perdre.
      post = {...freshPost, saved: freshPost.saved ?? post.saved};
      
      // Mettre à jour les compteurs
      const likeCountSpan = document.querySelector('.modal-like-count');
      const dislikeCountSpan = document.querySelector('.modal-dislike-count');
      if (likeCountSpan) likeCountSpan.textContent = post.likesCount;
      if (dislikeCountSpan) dislikeCountSpan.textContent = post.dislikesCount;
      
      // Mettre à jour les états des boutons like/dislike/enregistrer
      const likeBtn = document.querySelector('.btn-modal-like');
      const dislikeBtn = document.querySelector('.btn-modal-dislike');
      const saveBtn = document.querySelector('.btn-modal-save');
      // Boolean() : classList.toggle(x, undefined) inverse l'état au lieu de
      // le forcer (les boutons J'aime / Je n'aime pas passaient en rouge).
      if (likeBtn) likeBtn.classList.toggle('active', Boolean(post.liked));
      if (dislikeBtn) dislikeBtn.classList.toggle('active', Boolean(post.disliked));
      if (saveBtn) {
        saveBtn.classList.toggle('active', Boolean(post.saved));
        saveBtn.textContent = saveButtonLabel(Boolean(post.saved));
      }
      // Publication déjà republiée : le bouton Republier disparaît.
      if (post.republished) {
        const republishBtn = document.querySelector('.btn-modal-republish');
        if (republishBtn) republishBtn.remove();
      }
      
      // Mettre à jour les commentaires
      const commentsContainer = document.getElementById('post-modal-comments');
      if (commentsContainer) {
        commentsContainer.innerHTML = (post.comments || []).map(comment => `
          <div class="modal-comment" data-comment-id="${comment.id}">
            <a class="comment-author" href="${getProfileHref(comment.author)}">${escapeHtml(comment.author)}</a>
            <span class="comment-text">${escapeHtml(comment.text)}</span>
            ${commentActionsHtml(comment)}
          </div>
        `).join('');
      }
    } catch (error) {
      console.error('Erreur lors de la mise à jour du modal:', error);
    }
  }
  
  // Fermer le modal au clic sur le fond
  const overlay = document.getElementById('post-modal-overlay');
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      closePostModal();
    }
  });
  
  // Fermer le modal au clic sur le bouton X
  document.getElementById('post-modal-close').addEventListener('click', closePostModal);
  
  // Fermer au clavier (Escape)
  document.addEventListener('keydown', handleEscapeKey);

  // Fermer lors d'un changement de page (ex. clic sur un profil) :
  // le modal est attaché au <body> et survivrait sinon au changement de vue.
  window.addEventListener('hashchange', closePostModal);

  // Un lien vers la page déjà affichée (ex. le nom de l'auteur quand on est
  // sur son profil) ne change pas le hash : sans ça, le modal resterait ouvert.
  overlay.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#/"]');
    if (link && link.getAttribute('href') === window.location.hash) {
      closePostModal();
    }
  });
  
  // Event listeners pour les boutons d'actions
  document.getElementById('post-modal-content').addEventListener('click', async (e) => {
    const likeBtn = e.target.closest('.btn-modal-like');
    const dislikeBtn = e.target.closest('.btn-modal-dislike');
    const saveBtn = e.target.closest('.btn-modal-save');
    const republishBtn = e.target.closest('.btn-modal-republish');
    const reportBtn = e.target.closest('.btn-modal-report');
    const commentLikeBtn = e.target.closest('.btn-comment-like');
    const commentDislikeBtn = e.target.closest('.btn-comment-dislike');
    const commentReportBtn = e.target.closest('.btn-comment-report');
    
    if (likeBtn) {
      try {
        const newLikeState = !post.liked;
        await toggleLike(post.id, newLikeState);

        if (newLikeState) {
          addNotification('like', `Vous avez aimé la publication de ${post.author}`, {postId: post.id});
        }

        // Émission de la notification Socket.io
        if (newLikeState && window.socket) {
          const currentPseudo = localStorage.getItem('instaclone_user') || 'Moi';
          window.socket.emit('like_post', {
            postId: post.id,
            author: post.author,
            likedBy: currentPseudo,
          });
        }

        await updateModalData();
      } catch (error) {
        console.error('Erreur like:', error);
      }
    }
    
    if (dislikeBtn) {
      try {
        const newDislikeState = !post.disliked;
        await toggleDislike(post.id, newDislikeState);

        if (newDislikeState) {
          addNotification('dislike', `Vous n'avez pas aimé la publication de ${post.author}`, {postId: post.id});
        }
        await updateModalData();
      } catch (error) {
        console.error('Erreur dislike:', error);
      }
    }

    if (saveBtn) {
      try {
        const saved = !saveBtn.classList.contains('active');
        await toggleSavedPost(post.id, saved);
        saveBtn.classList.toggle('active', saved);
        saveBtn.textContent = saveButtonLabel(saved);
        if (saved) {
          addNotification('save', 'Vous avez enregistré une publication', {postId: post.id});
        }
        post.saved = saved;
        window.dispatchEvent(
          new CustomEvent('saved-post-changed', {
            detail: {postId: post.id, saved},
          }),
        );
      } catch (error) {
        console.error("Erreur lors de l'enregistrement :", error);
      }
    }
    
    if (republishBtn) {
      try {
        await republishPost(post.id);
        addNotification('republish', 'Vous avez republié une publication', {postId: post.id});
        showToast('Publication republiée avec succès !', 'success');
        republishBtn.remove();
        post.republished = true;
        // Le fil affiché derrière le modal masque lui aussi le bouton.
        window.dispatchEvent(
          new CustomEvent('post-republished', {detail: {postId: post.id}}),
        );
        await updateModalData();
      } catch (error) {
        console.error('Erreur republication:', error);
      }
    }
    
    if (reportBtn) {
      // Même menu de signalement (motifs + confirmation) que dans le fil.
      openReportDialog(post.id, () => {
        reportBtn.textContent = '🚩 Signalée ✓';
        reportBtn.disabled = true;
      });
    }
    
    // Actions sur les commentaires
    if (commentLikeBtn) {
      const commentId = parseInt(commentLikeBtn.dataset.commentId, 10);
      const comment = post.comments.find(c => c.id === commentId);
      if (comment) {
        const aime = !comment.liked;
        comment.liked = aime;
        if (aime) comment.disliked = false;

        try {
          const etat = await toggleCommentLike(commentId, aime);
          comment.likesCount = etat.likesCount;
          comment.dislikesCount = etat.dislikesCount;
        } catch (erreur) {
          // Serveur injoignable : on garde l'affichage local cohérent.
          comment.likesCount = Math.max(0, (comment.likesCount || 0) + (aime ? 1 : -1));
          if (aime) comment.dislikesCount = Math.max(0, (comment.dislikesCount || 0) - 1);
          console.warn('Réaction non enregistrée :', erreur.message);
        }

        rafraichirActionsCommentaire(comment);

        if (aime) {
          addNotification('like', `Vous avez aimé le commentaire de ${comment.author}`, {postId: post.id});
        }
      }
    }

    if (commentDislikeBtn) {
      const commentId = parseInt(commentDislikeBtn.dataset.commentId, 10);
      const comment = post.comments.find(c => c.id === commentId);
      if (comment) {
        const deteste = !comment.disliked;
        comment.disliked = deteste;
        if (deteste) comment.liked = false;

        try {
          const etat = await toggleCommentDislike(commentId, deteste);
          comment.likesCount = etat.likesCount;
          comment.dislikesCount = etat.dislikesCount;
        } catch (erreur) {
          comment.dislikesCount = Math.max(0, (comment.dislikesCount || 0) + (deteste ? 1 : -1));
          if (deteste) comment.likesCount = Math.max(0, (comment.likesCount || 0) - 1);
          console.warn('Réaction non enregistrée :', erreur.message);
        }

        rafraichirActionsCommentaire(comment);

        if (deteste) {
          addNotification('dislike', `Vous n'avez pas aimé le commentaire de ${comment.author}`, {postId: post.id});
        }
      }
    }
    
    if (commentReportBtn) {
      const commentId = parseInt(commentReportBtn.dataset.commentId, 10);
      await reportComment(commentId, 'Signalement de commentaire');
      addNotification('report', 'Vous avez signalé un commentaire', {postId: post.id});
      showToast('Commentaire signalé.', 'success');
    }
  });
}

/**
 * Construit les actions d'un commentaire : j'aime, je n'aime pas, signaler.
 *
 * Les compteurs et l'état actif sont rendus dès le chargement, pour que la
 * réaction soit visible immédiatement après un clic.
 *
 * @param {Object} comment Commentaire (id, auteur, texte, compteurs).
 * @return {string} HTML des actions.
 */
function commentActionsHtml(comment) {
  const aime = Boolean(comment.liked);
  const deteste = Boolean(comment.disliked);
  const nbAime = Number(comment.likesCount || 0);
  const nbDeteste = Number(comment.dislikesCount || 0);

  return `
    <div class="comment-actions">
      <button class="btn-comment-like${aime ? ' active' : ''}"
              data-comment-id="${comment.id}" title="J'aime">👍
        <span class="comment-count">${nbAime > 0 ? nbAime : ''}</span>
      </button>
      <button class="btn-comment-dislike${deteste ? ' active' : ''}"
              data-comment-id="${comment.id}" title="Je n'aime pas">👎
        <span class="comment-count">${nbDeteste > 0 ? nbDeteste : ''}</span>
      </button>
      <button class="btn-comment-report" data-comment-id="${comment.id}"
              title="Signaler ce commentaire" aria-label="Signaler ce commentaire">🚩</button>
    </div>`;
}

/**
 * Met à jour à l'écran les actions d'un commentaire après un clic.
 * @param {Object} comment Commentaire modifié (id, compteurs, états).
 * @return {void}
 */
function rafraichirActionsCommentaire(comment) {
  const conteneur = document.querySelector(
    `.modal-comment[data-comment-id="${comment.id}"]`,
  );
  if (!conteneur) return;

  const actions = conteneur.querySelector('.comment-actions');
  if (actions) actions.outerHTML = commentActionsHtml(comment);
}

/**
 * Ferme le modal.
 */
export function closePostModal() {
  const modal = document.getElementById('post-modal-overlay');
  if (modal) {
    modal.remove();
    // Nettoyer l'écouteur de clavier
    document.removeEventListener('keydown', handleEscapeKey);
    window.removeEventListener('hashchange', closePostModal);
  }
}

/**
 * Gestionnaire pour la touche Escape.
 * @param {KeyboardEvent} event Événement clavier.
 */
function handleEscapeKey(event) {
  if (event.key === 'Escape') {
    closePostModal();
  }
}
